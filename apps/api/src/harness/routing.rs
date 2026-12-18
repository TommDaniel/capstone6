//! `AgentRouter` (Strategy): before the Maestro hands a task off, a router decides *which*
//! specialist gets it. `JevRouter` asks TypeSafe's JEV (a typed `choice` decision, fast and cheap);
//! on any error or low confidence it falls back to `LlmRouter`, which trusts the Maestro's own LLM.
//! `ScriptedRouter` is the deterministic version for tests and the keyless demo (ADR 0008, 0011).

use std::sync::Arc;

use async_trait::async_trait;
use laravel::http::client;
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::harness::llm::{ChatMessage, ChatRequest, LlmProvider, Usage};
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
    /// What deciding cost (JEV and/or the LLM router's extra call); added to the parent run.
    pub usage: Usage,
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
            usage: Usage::default(),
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

    async fn ask(&self, request: &RoutingRequest<'_>) -> (Option<String>, Usage) {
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

        let Ok(response) = self.provider.complete(&chat).await else {
            return (None, Usage::default());
        };
        let answer = response.content.unwrap_or_default().to_lowercase();
        let chosen = request
            .options
            .iter()
            .find(|option| answer.contains(&option.slug))
            .map(|option| option.slug.clone());

        (chosen, response.usage)
    }
}

#[async_trait]
impl AgentRouter for LlmRouter {
    async fn route(&self, request: &RoutingRequest<'_>) -> laravel::Result<RoutingDecision> {
        let (chosen, usage) = match request.valid_hint() {
            Some(hint) => (Some(hint.to_owned()), Usage::default()),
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
            usage,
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

/// JEV via OpenRouter's decisions endpoint (`POST {base}/decisions`, confirmed 17/12/2026): one
/// typed `choice` question. Any error, refusal, invalid option or low confidence falls back to the
/// LLM router; whatever JEV charged is still added to the decision's usage.
pub struct JevRouter {
    settings: HarnessSettings,
    fallback: LlmRouter,
}

type JevChoice = (String, Option<f64>);

impl JevRouter {
    pub fn new(settings: HarnessSettings, fallback: LlmRouter) -> Self {
        Self { settings, fallback }
    }

    async fn ask_jev(&self, request: &RoutingRequest<'_>) -> (Result<JevChoice, String>, Usage) {
        let payload = match self.post_decision(request).await {
            Ok(payload) => payload,
            Err(reason) => return (Err(reason), Usage::default()),
        };

        let choice = read_jev_choice(&payload).ok_or_else(|| "JEV: resposta sem uma escolha reconhecível".to_owned());

        (choice, read_jev_usage(&payload))
    }

    async fn post_decision(&self, request: &RoutingRequest<'_>) -> Result<Value, String> {
        let url = format!("{}/decisions", self.settings.openrouter_base_url.trim_end_matches('/'));

        let response = client::post(url)
            .token(self.settings.openrouter_api_key.clone().unwrap_or_default())
            .header("X-Title", self.settings.openrouter_app_title.as_str())
            .json(jev_request(&self.settings.jev_model, request))
            .timeout(10.seconds())
            .await
            .map_err(|error| format!("JEV indisponível: {error}"))?;

        let payload: Value = response.json().unwrap_or(Value::Null);

        if !response.successful() {
            return Err(jev_error(&response.status().to_string(), &payload));
        }

        Ok(payload)
    }

    /// The JEV's own verdict: valid option and confident enough, or the reason it is not trusted.
    fn judge(&self, request: &RoutingRequest<'_>, answer: Result<JevChoice, String>) -> Result<JevChoice, String> {
        let (chosen, confidence) = answer?;

        if !request.is_option(&chosen) {
            return Err(format!("JEV escolheu uma opção inválida: {chosen}"));
        }

        match confidence.filter(|probability| *probability < self.settings.jev_min_confidence) {
            Some(probability) => Err(format!("confiança do JEV baixa ({probability:.2})")),
            None => Ok((chosen, confidence)),
        }
    }

    async fn fall_back(
        &self,
        request: &RoutingRequest<'_>,
        reason: String,
        jev_usage: Usage,
    ) -> laravel::Result<RoutingDecision> {
        let mut decision = self.fallback.route(request).await?;
        decision.fallback_reason = Some(reason);
        decision.usage = jev_usage + decision.usage;

        Ok(decision)
    }
}

#[async_trait]
impl AgentRouter for JevRouter {
    async fn route(&self, request: &RoutingRequest<'_>) -> laravel::Result<RoutingDecision> {
        let (answer, usage) = self.ask_jev(request).await;

        match self.judge(request, answer) {
            Ok((chosen, confidence)) => Ok(RoutingDecision {
                router: "jev",
                chosen,
                confidence,
                fallback_reason: None,
                usage,
            }),
            Err(reason) => self.fall_back(request, reason, usage).await,
        }
    }
}

/// `"JEV respondeu 400 Bad Request: <error.message>"` (the message only when there is one).
fn jev_error(status: &str, payload: &Value) -> String {
    match payload.pointer("/error/message").and_then(Value::as_str) {
        Some(message) => format!("JEV respondeu {status}: {message}"),
        None => format!("JEV respondeu {status}"),
    }
}

/// The decision body: `state` is the task, one `choice` question whose criteria are the delegable
/// agents' descriptions.
pub fn jev_request(model: &str, request: &RoutingRequest<'_>) -> Value {
    let criteria: serde_json::Map<String, Value> = request
        .options
        .iter()
        .map(|option| (option.slug.clone(), json!(option.description)))
        .collect();

    json!({
        "model": model,
        "state": request.task,
        "questions": {
            "agent": {
                "type": "choice",
                "instructions": "Qual agente deve executar esta tarefa?",
                "criteria": criteria,
            }
        },
    })
}

/// Reads `answers.agent`: the `choice`, with `probabilities[choice]` (or `confidence`) as the
/// probability. A `refusal` or any other shape is "no answer" (`None`).
pub fn read_jev_choice(payload: &Value) -> Option<JevChoice> {
    let answer = payload.pointer("/answers/agent")?;
    if answer.get("type").and_then(Value::as_str) != Some("choice") {
        return None;
    }

    let choice = answer.get("choice")?.as_str()?;
    let probability = answer
        .pointer(&format!("/probabilities/{choice}"))
        .and_then(Value::as_f64)
        .or_else(|| answer.get("confidence").and_then(Value::as_f64));

    Some((choice.to_owned(), probability))
}

/// The decisions endpoint reports `input_tokens`/`output_tokens`/`cost` (not the chat names).
pub fn read_jev_usage(payload: &Value) -> Usage {
    let count = |key: &str| {
        payload
            .pointer(&format!("/usage/{key}"))
            .and_then(Value::as_u64)
            .unwrap_or(0) as u32
    };

    Usage {
        tokens_in: count("input_tokens"),
        tokens_out: count("output_tokens"),
        cost_usd: payload.pointer("/usage/cost").and_then(Value::as_f64).unwrap_or(0.0),
    }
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

        assert_eq!(body["model"], "~typesafe/jev-latest");
        assert_eq!(body["state"], "quanto é 2+2?");
        assert_eq!(body["questions"]["agent"]["type"], "choice");
        assert_eq!(body["questions"]["agent"]["criteria"]["operador"], "contas e tickets");
    }

    #[test]
    fn a_jev_choice_is_read_from_the_answers_with_its_probability() {
        let real = json!({ "answers": { "agent": { "type": "choice", "choice": "operador",
            "probabilities": { "pesquisador": 0, "operador": 1 }, "confidence": 1 } } });
        assert_eq!(read_jev_choice(&real), Some(("operador".into(), Some(1.0))));

        let only_confidence =
            json!({ "answers": { "agent": { "type": "choice", "choice": "pesquisador", "confidence": 0.4 } } });
        assert_eq!(
            read_jev_choice(&only_confidence),
            Some(("pesquisador".into(), Some(0.4)))
        );
    }

    #[test]
    fn a_refusal_or_an_unknown_shape_is_no_answer() {
        assert_eq!(
            read_jev_choice(&json!({ "answers": { "agent": { "type": "refusal" } } })),
            None
        );
        assert_eq!(
            read_jev_choice(&json!({ "choices": [{ "message": { "content": "operador" } }] })),
            None
        );
    }

    #[test]
    fn the_jev_usage_uses_the_decisions_field_names() {
        let usage =
            read_jev_usage(&json!({ "usage": { "input_tokens": 345, "output_tokens": 35, "cost": 0.000007245 } }));

        assert_eq!((usage.tokens_in, usage.tokens_out), (345, 35));
        assert!((usage.cost_usd - 0.000007245).abs() < 1e-12);
        assert_eq!(read_jev_usage(&json!({})), Usage::default());
    }

    #[test]
    fn an_http_error_keeps_the_jev_message() {
        let payload = json!({ "error": { "code": 400, "message": "bad state" } });

        assert_eq!(
            jev_error("400 Bad Request", &payload),
            "JEV respondeu 400 Bad Request: bad state"
        );
        assert_eq!(
            jev_error("503 Service Unavailable", &Value::Null),
            "JEV respondeu 503 Service Unavailable"
        );
    }
}
