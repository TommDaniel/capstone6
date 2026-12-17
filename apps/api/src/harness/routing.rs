//! `AgentRouter` (Strategy): before the Maestro hands a task off, a router decides *which*
//! specialist gets it. `JevRouter` asks TypeSafe's JEV (a typed `choice` decision, fast and cheap);
//! on any error or low confidence it falls back to `LlmRouter`, which trusts the Maestro's own LLM.
//! `ScriptedRouter` is the deterministic version for tests and the keyless demo (ADR 0008, 0011).

use std::sync::Arc;

use async_trait::async_trait;
use laravel::http::client;
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::harness::llm::{ChatMessage, ChatRequest, LlmProvider};
use crate::harness::settings::HarnessSettings;
use crate::models::ProviderPrefs;

#[derive(Clone, Debug, PartialEq)]
pub struct AgentOption {
    pub slug: String,
    pub description: String,
}

pub struct RoutingRequest<'a> {
    pub task: &'a str,
    /// The agent the Maestro's LLM itself named in the tool call, if any.
    pub hint: Option<&'a str>,
    pub options: &'a [AgentOption],
    /// The delegating agent (its model answers when the LLM router has to ask).
    pub caller_slug: &'a str,
    pub caller_model: &'a str,
}

impl RoutingRequest<'_> {
    fn is_option(&self, slug: &str) -> bool {
        self.options.iter().any(|option| option.slug == slug)
    }

    fn valid_hint(&self) -> Option<&str> {
        self.hint.filter(|hint| self.is_option(hint))
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct RoutingDecision {
    pub router: &'static str,
    pub chosen: String,
    pub confidence: Option<f64>,
    pub fallback_reason: Option<String>,
}

#[async_trait]
pub trait AgentRouter: Send + Sync {
    async fn route(&self, request: &RoutingRequest<'_>) -> laravel::Result<RoutingDecision>;
}

/// Deterministic: keywords in the task pick the specialist (calc/ticket/issues → operador).
pub struct ScriptedRouter;

const OPERATOR_WORDS: [&str; 8] = [
    "#calc", "#ticket", "#issues", "calcul", "conta", "ticket", "issue", "github",
];

#[async_trait]
impl AgentRouter for ScriptedRouter {
    async fn route(&self, request: &RoutingRequest<'_>) -> laravel::Result<RoutingDecision> {
        let task = request.task.to_lowercase();
        let preferred = if OPERATOR_WORDS.iter().any(|word| task.contains(word)) {
            "operador"
        } else {
            "pesquisador"
        };

        let chosen = [Some(preferred), request.valid_hint()]
            .into_iter()
            .flatten()
            .find(|slug| request.is_option(slug))
            .or_else(|| request.options.first().map(|option| option.slug.as_str()))
            .ok_or_else(|| laravel::Error::msg("nenhum agente delegável disponível"))?;

        Ok(RoutingDecision {
            router: "scripted",
            chosen: chosen.to_owned(),
            confidence: Some(if chosen == preferred { 0.9 } else { 0.5 }),
            fallback_reason: None,
        })
    }
}

/// The Maestro's own LLM decides: first the agent it already named in the tool call (free),
/// otherwise one short extra call asking for a slug.
pub struct LlmRouter {
    provider: Arc<dyn LlmProvider>,
}

impl LlmRouter {
    pub fn new(provider: Arc<dyn LlmProvider>) -> Self {
        Self { provider }
    }

    async fn ask(&self, request: &RoutingRequest<'_>) -> Option<String> {
        let options: Vec<String> = request
            .options
            .iter()
            .map(|option| format!("- {}: {}", option.slug, option.description))
            .collect();

        let chat = ChatRequest {
            model: request.caller_model.to_owned(),
            effort: None,
            provider_prefs: ProviderPrefs::default(),
            messages: vec![
                ChatMessage::system("Escolha o agente mais adequado para a tarefa. Responda só com o slug, nada mais."),
                ChatMessage::user(format!("Tarefa: {}\n\nAgentes:\n{}", request.task, options.join("\n"))),
            ],
            tools: Vec::new(),
            allow_tools: false,
            max_tokens: Some(20),
            agent_slug: request.caller_slug.to_owned(),
        };

        let answer = self.provider.complete(&chat).await.ok()?.content?.to_lowercase();

        request
            .options
            .iter()
            .find(|option| answer.contains(&option.slug))
            .map(|option| option.slug.clone())
    }
}

#[async_trait]
impl AgentRouter for LlmRouter {
    async fn route(&self, request: &RoutingRequest<'_>) -> laravel::Result<RoutingDecision> {
        let chosen = match request.valid_hint() {
            Some(hint) => Some(hint.to_owned()),
            None => self.ask(request).await,
        };

        let (chosen, fallback_reason) = match chosen {
            Some(slug) => (slug, None),
            None => (
                first_option(request)?,
                Some("o LLM não indicou um agente válido: usado o primeiro delegável".to_owned()),
            ),
        };

        Ok(RoutingDecision {
            router: "llm",
            chosen,
            confidence: None,
            fallback_reason,
        })
    }
}

fn first_option(request: &RoutingRequest<'_>) -> laravel::Result<String> {
    request
        .options
        .first()
        .map(|option| option.slug.clone())
        .ok_or_else(|| laravel::Error::msg("nenhum agente delegável disponível"))
}

/// JEV via OpenRouter. The exact decision endpoint is not confirmed yet, so the request is built
/// in `jev_request` and read in `read_jev_choice` only; any surprise falls back to the LLM router.
pub struct JevRouter {
    settings: HarnessSettings,
    fallback: LlmRouter,
}

impl JevRouter {
    pub fn new(settings: HarnessSettings, fallback: LlmRouter) -> Self {
        Self { settings, fallback }
    }

    async fn ask_jev(&self, request: &RoutingRequest<'_>) -> Result<(String, Option<f64>), String> {
        let url = format!(
            "{}/chat/completions",
            self.settings.openrouter_base_url.trim_end_matches('/')
        );

        let response = client::post(url)
            .token(self.settings.openrouter_api_key.clone().unwrap_or_default())
            .header("X-Title", self.settings.openrouter_app_title.as_str())
            .json(jev_request(&self.settings.jev_model, request))
            .timeout(10.seconds())
            .await
            .map_err(|error| format!("JEV indisponível: {error}"))?;

        if !response.successful() {
            return Err(format!("JEV respondeu {}", response.status()));
        }

        let payload: Value = response
            .json()
            .map_err(|error| format!("JEV: resposta inválida ({error})"))?;

        read_jev_choice(&payload).ok_or_else(|| "JEV: resposta sem uma escolha reconhecível".to_owned())
    }

    async fn fall_back(&self, request: &RoutingRequest<'_>, reason: String) -> laravel::Result<RoutingDecision> {
        let mut decision = self.fallback.route(request).await?;
        decision.fallback_reason = Some(reason);

        Ok(decision)
    }
}

#[async_trait]
impl AgentRouter for JevRouter {
    async fn route(&self, request: &RoutingRequest<'_>) -> laravel::Result<RoutingDecision> {
        let (chosen, confidence) = match self.ask_jev(request).await {
            Ok(choice) => choice,
            Err(reason) => return self.fall_back(request, reason).await,
        };

        if !request.is_option(&chosen) {
            return self
                .fall_back(request, format!("JEV escolheu uma opção inválida: {chosen}"))
                .await;
        }

        if let Some(probability) = confidence.filter(|probability| *probability < self.settings.jev_min_confidence) {
            return self
                .fall_back(request, format!("confiança do JEV baixa ({probability:.2})"))
                .await;
        }

        Ok(RoutingDecision {
            router: "jev",
            chosen,
            confidence,
            fallback_reason: None,
        })
    }
}

/// A `choice` decision: the options are the delegable agents, the criteria their descriptions.
pub fn jev_request(model: &str, request: &RoutingRequest<'_>) -> Value {
    let criteria: serde_json::Map<String, Value> = request
        .options
        .iter()
        .map(|option| (option.slug.clone(), json!(option.description)))
        .collect();

    let decision = json!({
        "primitive": "choice",
        "question": format!("Qual agente deve executar esta tarefa? {}", request.task),
        "criteria": criteria,
    });

    json!({
        "model": model,
        "messages": [{ "role": "user", "content": decision.to_string() }],
    })
}

/// Accepts `decisions[0]` at the top level or as JSON in the message content, with the choice under
/// `choice`/`option`/`answer` and the probability under `probability`/`confidence`/`score`.
pub fn read_jev_choice(payload: &Value) -> Option<(String, Option<f64>)> {
    let decision = payload
        .pointer("/decisions/0")
        .cloned()
        .or_else(|| decision_in_content(payload))?;

    let choice = ["choice", "option", "answer"]
        .iter()
        .find_map(|key| decision.get(*key).and_then(Value::as_str))?;
    let probability = ["probability", "confidence", "score"]
        .iter()
        .find_map(|key| decision.get(*key).and_then(Value::as_f64));

    Some((choice.to_owned(), probability))
}

fn decision_in_content(payload: &Value) -> Option<Value> {
    let content = payload.pointer("/choices/0/message/content")?.as_str()?;
    let parsed: Value = serde_json::from_str(content.trim()).ok()?;

    parsed.pointer("/decisions/0").cloned().or(Some(parsed))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn options() -> Vec<AgentOption> {
        vec![
            AgentOption {
                slug: "pesquisador".into(),
                description: "documentação".into(),
            },
            AgentOption {
                slug: "operador".into(),
                description: "contas e tickets".into(),
            },
        ]
    }

    #[test]
    fn the_jev_request_is_a_choice_over_the_delegable_agents() {
        let options = options();
        let request = RoutingRequest {
            task: "quanto é 2+2?",
            hint: None,
            options: &options,
            caller_slug: "maestro",
            caller_model: "deepseek/deepseek-v4.1-flash",
        };

        let body = jev_request("~typesafe/jev-latest", &request);
        let decision: Value = serde_json::from_str(body["messages"][0]["content"].as_str().unwrap()).unwrap();

        assert_eq!(body["model"], "~typesafe/jev-latest");
        assert_eq!(decision["primitive"], "choice");
        assert_eq!(decision["criteria"]["operador"], "contas e tickets");
    }

    #[test]
    fn a_jev_choice_is_read_from_decisions_or_from_the_content() {
        let top = json!({ "decisions": [{ "choice": "operador", "probability": 0.82 }] });
        assert_eq!(read_jev_choice(&top), Some(("operador".into(), Some(0.82))));

        let content = json!({ "choices": [{ "message": { "content": "{\"decisions\":[{\"option\":\"pesquisador\",\"score\":0.4}]}" } }] });
        assert_eq!(read_jev_choice(&content), Some(("pesquisador".into(), Some(0.4))));

        assert_eq!(
            read_jev_choice(&json!({ "choices": [{ "message": { "content": "operador" } }] })),
            None
        );
    }
}
