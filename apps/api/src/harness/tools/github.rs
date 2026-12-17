use async_trait::async_trait;
use laravel::http::client;
use laravel::prelude::*;
use serde_json::{Value, json};

use super::{Tool, ToolContext, ToolError};

/// Searches issues of a public GitHub repository (REST search API). `GITHUB_TOKEN` is optional and
/// only raises the rate limit. In scripted mode it answers from a local fixture, so tests stay offline.
pub struct GithubSearchIssues;

const FIXTURE: &str = include_str!("../../../resources/fixtures/github_issues.json");

#[async_trait]
impl Tool for GithubSearchIssues {
    fn name(&self) -> &'static str {
        "github_search_issues"
    }

    fn description(&self) -> &'static str {
        "Busca issues de um repositório público do GitHub (dono/nome) por palavras-chave."
    }

    fn input_schema(&self) -> Value {
        json!({
            "type": "object",
            "properties": {
                "repo": { "type": "string", "description": "dono/nome, ex.: laravel/framework", "minLength": 3, "maxLength": 140 },
                "query": { "type": "string", "description": "palavras-chave", "minLength": 1, "maxLength": 200 },
                "state": { "type": "string", "enum": ["open", "closed", "all"] },
                "limit": { "type": "integer", "minimum": 1, "maximum": 10 }
            },
            "required": ["repo", "query"],
            "additionalProperties": false
        })
    }

    async fn execute(&self, arguments: &Value, context: &ToolContext<'_>) -> Result<Value, ToolError> {
        let search = Search::from_arguments(arguments)?;

        let payload: Value = if context.settings.is_scripted() {
            serde_json::from_str(FIXTURE).map_err(|error| ToolError::new(error.to_string()))?
        } else {
            search.call(context.settings.github_token.as_deref()).await?
        };

        Ok(search.summarize(&payload, context.settings.is_scripted()))
    }
}

struct Search {
    repo: String,
    query: String,
    state: String,
    limit: usize,
}

impl Search {
    fn from_arguments(arguments: &Value) -> Result<Self, ToolError> {
        let repo = arguments["repo"].as_str().unwrap_or_default().to_owned();

        if !is_repo_name(&repo) {
            return Err(ToolError::new("repo deve ter o formato dono/nome"));
        }

        Ok(Self {
            repo,
            query: arguments["query"].as_str().unwrap_or_default().to_owned(),
            state: arguments["state"].as_str().unwrap_or("open").to_owned(),
            limit: arguments["limit"].as_u64().unwrap_or(5) as usize,
        })
    }

    fn github_query(&self) -> String {
        let state = match self.state.as_str() {
            "all" => String::new(),
            state => format!(" state:{state}"),
        };

        format!("{} repo:{} is:issue{state}", self.query, self.repo)
    }

    async fn call(&self, token: Option<&str>) -> Result<Value, ToolError> {
        let mut request = client::get("https://api.github.com/search/issues")
            .query(json!({ "q": self.github_query(), "per_page": self.limit }))
            .header("accept", "application/vnd.github+json")
            .header("user-agent", "colmeia-agent")
            .timeout(15.seconds());

        if let Some(token) = token.filter(|token| !token.is_empty()) {
            request = request.token(token);
        }

        let response = request
            .await
            .map_err(|error| ToolError::new(format!("falha ao chamar o GitHub: {error}")))?;

        if !response.successful() {
            return Err(ToolError::new(format!("o GitHub respondeu {}", response.status())));
        }

        response.json().map_err(|error| ToolError::new(error.to_string()))
    }

    fn summarize(&self, payload: &Value, from_fixture: bool) -> Value {
        let issues: Vec<Value> = payload["items"]
            .as_array()
            .into_iter()
            .flatten()
            .take(self.limit)
            .map(|issue| {
                json!({
                    "number": issue["number"],
                    "title": issue["title"],
                    "state": issue["state"],
                    "url": issue["html_url"],
                    "comments": issue["comments"],
                    "author": issue["user"]["login"],
                })
            })
            .collect();

        json!({
            "repo": self.repo,
            "query": self.github_query(),
            "total_count": payload["total_count"],
            "issues": issues,
            "source": if from_fixture { "fixture" } else { "github" },
        })
    }
}

fn is_repo_name(repo: &str) -> bool {
    let valid = |part: &str| {
        !part.is_empty()
            && part
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
    };

    matches!(repo.split_once('/'), Some((owner, name)) if valid(owner) && valid(name))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn repo_names_are_checked() {
        assert!(is_repo_name("laravel/framework"));
        assert!(!is_repo_name("laravel"));
        assert!(!is_repo_name("../etc/passwd"));
        assert!(!is_repo_name("a/b/c"));
    }

    #[test]
    fn the_query_targets_the_repo_and_state() {
        let search =
            Search::from_arguments(&json!({ "repo": "laravel/framework", "query": "queue", "state": "open" })).unwrap();

        assert_eq!(
            search.github_query(),
            "queue repo:laravel/framework is:issue state:open"
        );
    }

    #[test]
    fn the_fixture_is_summarized_and_limited() {
        let search = Search::from_arguments(&json!({ "repo": "laravel/framework", "query": "q", "limit": 2 })).unwrap();

        let summary = search.summarize(&serde_json::from_str(FIXTURE).unwrap(), true);

        assert_eq!(summary["issues"].as_array().unwrap().len(), 2);
        assert_eq!(summary["issues"][0]["number"], 51234);
        assert_eq!(summary["source"], "fixture");
    }
}
