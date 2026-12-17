use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::sync::LazyLock;

use async_trait::async_trait;
use laravel::http::client::{self, reqwest};
use laravel::prelude::*;
use regex::Regex;
use serde_json::{Value, json};
use url::{Host, Url};

use super::{Tool, ToolContext, ToolError};

/// Reads a web page as plain text, only from allowlisted domains and never from private
/// addresses (SSRF protection: no localhost, no 10.x/192.168.x, no cloud metadata IPs).
pub struct FetchUrl;

const MAX_BODY_BYTES: usize = 512 * 1024;
const MAX_TEXT_CHARS: usize = 20_000;
const FIXTURE_PAGE: &str = include_str!("../../../resources/fixtures/fetch_page.html");

#[async_trait]
impl Tool for FetchUrl {
    fn name(&self) -> &'static str {
        "fetch_url"
    }

    fn description(&self) -> &'static str {
        "Lê uma página web (somente domínios da lista permitida) e devolve o texto dela."
    }

    fn input_schema(&self) -> Value {
        json!({
            "type": "object",
            "properties": {
                "url": { "type": "string", "description": "URL http(s) completa", "minLength": 8, "maxLength": 2000 }
            },
            "required": ["url"],
            "additionalProperties": false
        })
    }

    async fn execute(&self, arguments: &Value, context: &ToolContext<'_>) -> Result<Value, ToolError> {
        let raw = arguments["url"].as_str().unwrap_or_default();
        let url = check_url(raw, &context.settings.allowed_domains())?;

        let html = if context.settings.is_scripted() {
            FIXTURE_PAGE.to_owned()
        } else {
            download(&url).await?
        };

        Ok(json!({
            "url": url.as_str(),
            "title": page_title(&html),
            "text": page_text(&html).chars().take(MAX_TEXT_CHARS).collect::<String>(),
            "source": if context.settings.is_scripted() { "fixture" } else { "web" },
        }))
    }
}

/// All the static checks: scheme, private/loopback hosts and the domain allowlist.
pub fn check_url(raw: &str, allowlist: &[String]) -> Result<Url, ToolError> {
    let url = Url::parse(raw).map_err(|_| ToolError::new("URL inválida"))?;

    if !matches!(url.scheme(), "http" | "https") {
        return Err(ToolError::new("só URLs http(s) são permitidas"));
    }

    match url.host() {
        Some(Host::Domain(domain)) => check_domain(domain, allowlist)?,
        Some(Host::Ipv4(ip)) => check_ip(IpAddr::V4(ip))?,
        Some(Host::Ipv6(ip)) => check_ip(IpAddr::V6(ip))?,
        None => return Err(ToolError::new("URL sem host")),
    }

    Ok(url)
}

fn check_domain(domain: &str, allowlist: &[String]) -> Result<(), ToolError> {
    let domain = domain.to_lowercase();

    if domain == "localhost" || domain.ends_with(".localhost") || domain.ends_with(".internal") {
        return Err(ToolError::new("endereço interno bloqueado (proteção SSRF)"));
    }

    let allowed = allowlist
        .iter()
        .any(|entry| domain == *entry || domain.ends_with(&format!(".{entry}")));

    if !allowed {
        return Err(ToolError::new(format!("domínio fora da lista permitida: {domain}")));
    }

    Ok(())
}

fn check_ip(ip: IpAddr) -> Result<(), ToolError> {
    if is_private(ip) {
        return Err(ToolError::new("IP privado ou local bloqueado (proteção SSRF)"));
    }

    Err(ToolError::new(
        "acesso direto por IP não é permitido: use um domínio da lista",
    ))
}

pub fn is_private(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_private_v4(v4),
        IpAddr::V6(v6) => is_private_v6(v6),
    }
}

/// Private, loopback, link-local (cloud metadata), unspecified, broadcast, documentation and CGNAT.
fn is_private_v4(ip: Ipv4Addr) -> bool {
    let [a, b, ..] = ip.octets();
    let is_cgnat = a == 100 && (64..128).contains(&b);

    ip.is_private()
        || ip.is_loopback()
        || ip.is_link_local()
        || ip.is_unspecified()
        || ip.is_broadcast()
        || ip.is_documentation()
        || is_cgnat
}

/// Loopback, unspecified, unique-local (fc00::/7), link-local (fe80::/10) and mapped private IPv4.
fn is_private_v6(ip: Ipv6Addr) -> bool {
    let first = ip.segments()[0];
    let is_unique_local = (first & 0xfe00) == 0xfc00;
    let is_link_local = (first & 0xffc0) == 0xfe80;

    ip.is_loopback()
        || ip.is_unspecified()
        || is_unique_local
        || is_link_local
        || ip.to_ipv4_mapped().is_some_and(is_private_v4)
}

/// An allowlisted name could still resolve to an internal address (DNS rebinding), so every
/// resolved IP is checked too, and redirects are not followed.
async fn download(url: &Url) -> Result<String, ToolError> {
    let host = url.host_str().unwrap_or_default().to_owned();
    let port = url.port_or_known_default().unwrap_or(443);

    let addresses = tokio::net::lookup_host((host.as_str(), port))
        .await
        .map_err(|_| ToolError::new("não foi possível resolver o domínio"))?;

    for address in addresses {
        if is_private(address.ip()) {
            return Err(ToolError::new("o domínio aponta para um IP privado (proteção SSRF)"));
        }
    }

    let response = client::get(url.as_str())
        .configure_transport(|transport| transport.redirect(reqwest::redirect::Policy::none()))
        .timeout(10.seconds())
        .await
        .map_err(|error| ToolError::new(format!("falha ao baixar a página: {error}")))?;

    if !response.successful() {
        return Err(ToolError::new(format!("a página respondeu {}", response.status())));
    }

    let bytes = response.bytes();
    let body = &bytes[..bytes.len().min(MAX_BODY_BYTES)];

    Ok(String::from_utf8_lossy(body).into_owned())
}

static SCRIPTS: LazyLock<Option<Regex>> =
    LazyLock::new(|| Regex::new(r"(?is)<(script|style|noscript)[^>]*>.*?</(script|style|noscript)>").ok());
static TAGS: LazyLock<Option<Regex>> = LazyLock::new(|| Regex::new(r"(?s)<[^>]+>").ok());
static TITLE: LazyLock<Option<Regex>> = LazyLock::new(|| Regex::new(r"(?is)<title[^>]*>(.*?)</title>").ok());

pub fn page_title(html: &str) -> Option<String> {
    let title = TITLE.as_ref()?.captures(html)?.get(1)?.as_str().trim();

    (!title.is_empty()).then(|| decode_entities(title))
}

pub fn page_text(html: &str) -> String {
    let (Some(scripts), Some(tags)) = (SCRIPTS.as_ref(), TAGS.as_ref()) else {
        return String::new();
    };

    let without_scripts = scripts.replace_all(html, " ");
    let without_head = TITLE.as_ref().map_or(without_scripts.to_string(), |title| {
        title.replace_all(&without_scripts, " ").to_string()
    });
    let text = tags.replace_all(&without_head, " ");

    decode_entities(&text.split_whitespace().collect::<Vec<_>>().join(" "))
}

fn decode_entities(text: &str) -> String {
    text.replace("&nbsp;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&amp;", "&")
}

#[cfg(test)]
mod tests {
    use std::net::IpAddr;

    use super::*;

    fn allowlist() -> Vec<String> {
        vec!["docs.rs".into(), "github.com".into()]
    }

    #[test]
    fn allowlisted_domains_and_subdomains_pass() {
        assert!(check_url("https://docs.rs/tokio", &allowlist()).is_ok());
        assert!(check_url("https://api.github.com/x", &allowlist()).is_ok());
    }

    #[test]
    fn other_domains_are_blocked() {
        let error = check_url("https://evil.com/docs.rs", &allowlist()).unwrap_err();
        assert!(error.message.contains("fora da lista"));

        assert!(check_url("https://docs.rs.evil.com/", &allowlist()).is_err());
        assert!(check_url("https://notdocs.rs/", &allowlist()).is_err());
    }

    #[test]
    fn private_and_local_targets_are_blocked() {
        for url in [
            "http://localhost:8080/api",
            "http://127.0.0.1/",
            "http://10.0.0.5/",
            "http://192.168.1.1/",
            "http://169.254.169.254/latest/meta-data",
            "http://[::1]/",
            "http://0.0.0.0/",
        ] {
            assert!(check_url(url, &allowlist()).is_err(), "{url} passed");
        }
    }

    #[test]
    fn only_http_schemes_are_accepted() {
        assert!(check_url("file:///etc/passwd", &allowlist()).is_err());
        assert!(check_url("ftp://docs.rs/", &allowlist()).is_err());
    }

    #[test]
    fn private_ranges_are_recognised() {
        assert!(is_private("100.64.0.1".parse::<IpAddr>().unwrap()));
        assert!(is_private("fd00::1".parse::<IpAddr>().unwrap()));
        assert!(is_private("::ffff:10.0.0.1".parse::<IpAddr>().unwrap()));
        assert!(!is_private("140.82.112.3".parse::<IpAddr>().unwrap()));
    }

    #[test]
    fn html_becomes_plain_text_without_scripts() {
        let text = page_text(FIXTURE_PAGE);

        assert!(text.starts_with("Crate tokio A runtime"));
        assert!(!text.contains("console.log"));
        assert!(!text.contains("color: red"));
        assert_eq!(page_title(FIXTURE_PAGE).as_deref(), Some("tokio - Rust"));
    }
}
