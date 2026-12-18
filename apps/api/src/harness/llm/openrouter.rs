use async_trait::async_trait;
use laravel::http::client;
use laravel::prelude::*;
use serde_json::{Map, Value, json};

use super::{ChatMessage, ChatRequest, ChatResponse, LlmError, LlmProvider, Role, ToolCall, Usage};
use crate::harness::catalog;
use crate::harness::settings::HarnessSettings;

/// Adapter between the harness and OpenRouter's Chat Completions API (OpenAI format).
/// Everything OpenRouter-specific (JSON shape, string arguments, `usage.cost`) stays in this file.
pub struct OpenRouterProvider {
    settings: HarnessSettings,
}

impl OpenRouterProvider {
    pub fn new(settings: HarnessSettings) -> Self {
        Self { settings }
    }

    async fn post(&self, body: Value) -> Result<Value, LlmError> {
        let key = self.settings.openrouter_api_key.clone().unwrap_or_default();
        let url = format!(
            "{}/chat/completions",
            self.settings.openrouter_base_url.trim_end_matches('/')
        );

        let response = client::post(url)
            .token(key)
            .header("X-Title", self.settings.openrouter_app_title.as_str())
            .header("HTTP-Referer", "http://localhost:3000")
            .json(body)
            .timeout(90.seconds())
            .await
            .map_err(|error| LlmError::Transport(error.to_string()))?;

        let payload: Value = response
            .json()
            .map_err(|error| LlmError::Malformed(error.to_string()))?;

        if response.failed() {
            return Err(LlmError::Upstream(upstream_message(&payload)));
        }

        Ok(payload)
    }
}

#[async_trait]
impl LlmProvider for OpenRouterProvider {
    fn name(&self) -> &'static str {
        "openrouter"
    }

    async fn complete(&self, request: &ChatRequest) -> Result<ChatResponse, LlmError> {
        let send_effort = match request.effort {
            Some(effort) => catalog::accepts_effort(&self.settings, &request.model, effort).await,
            None => false,
        };

        let payload = self.post(build_body(request, send_effort)).await?;
        let mut response = parse_response(&payload, &request.model)?;
        response.effort = request.effort.filter(|_| send_effort);

        Ok(response)
    }
}

/// The request body. `reasoning.effort` only goes out when the model accepts that value (REGRAS §4).
pub fn build_body(request: &ChatRequest, send_effort: bool) -> Value {
    let mut body = Map::new();
    body.insert("model".into(), json!(request.model));
    body.insert(
        "messages".into(),
        Value::Array(request.messages.iter().map(wire_message).collect()),
    );

    if !request.tools.is_empty() {
        let tools: Vec<Value> = request
            .tools
            .iter()
            .map(|tool| json!({ "type": "function", "function": tool }))
            .collect();
        body.insert("tools".into(), Value::Array(tools));
        body.insert(
            "tool_choice".into(),
            json!(if request.allow_tools { "auto" } else { "none" }),
        );
    }

    if let (true, Some(effort)) = (send_effort, request.effort) {
        body.insert("reasoning".into(), json!({ "effort": effort }));
    }

    if request.provider_prefs != Default::default() {
        body.insert("provider".into(), json!(request.provider_prefs));
    }

    if let Some(max_tokens) = request.max_tokens {
        body.insert("max_tokens".into(), json!(max_tokens));
    }

    Value::Object(body)
}

/// OpenAI wants tool arguments as a JSON *string*; we keep them parsed everywhere else.
fn wire_message(message: &ChatMessage) -> Value {
    let mut wire = json!({ "role": message.role, "content": message.content });

    if !message.tool_calls.is_empty() {
        wire["tool_calls"] = message
            .tool_calls
            .iter()
            .map(|call| {
                json!({
                    "id": call.id,
                    "type": "function",
                    "function": { "name": call.name, "arguments": call.arguments.to_string() },
                })
            })
            .collect();
    }

    if message.role == Role::Tool {
        wire["tool_call_id"] = json!(message.tool_call_id);
    }

    wire
}

pub fn parse_response(payload: &Value, requested_model: &str) -> Result<ChatResponse, LlmError> {
    if payload.get("error").is_some() {
        return Err(LlmError::Upstream(upstream_message(payload)));
    }

    let choice = payload
        .pointer("/choices/0")
        .ok_or_else(|| LlmError::Malformed("sem choices[0]".into()))?;
    let message = choice.get("message").cloned().unwrap_or(Value::Null);

    let tool_calls = message
        .get("tool_calls")
        .and_then(Value::as_array)
        .map(|calls| calls.iter().map(parse_tool_call).collect::<Result<Vec<_>, _>>())
        .transpose()?
        .unwrap_or_default();

    Ok(ChatResponse {
        content: message.get("content").and_then(Value::as_str).map(str::to_owned),
        tool_calls,
        finish_reason: choice
            .get("finish_reason")
            .and_then(Value::as_str)
            .unwrap_or("stop")
            .to_owned(),
        usage: parse_usage(payload.get("usage")),
        provider: payload.get("provider").and_then(Value::as_str).map(str::to_owned),
        model: payload
            .get("model")
            .and_then(Value::as_str)
            .unwrap_or(requested_model)
            .to_owned(),
        effort: None,
    })
}

/// A malformed `arguments` string is kept as `{"_raw": ...}` so schema validation rejects it
/// and the model gets an error tool_result instead of the run crashing...
fn parse_tool_call(call: &Value) -> Result<ToolCall, LlmError> {
    let id = call
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(|| LlmError::Malformed("tool_call sem id".into()))?;
    let function = call.get("function").cloned().unwrap_or(Value::Null);
    let name = function.get("name").and_then(Value::as_str).unwrap_or_default();
    let raw = function.get("arguments").and_then(Value::as_str).unwrap_or("{}");

    let arguments = serde_json::from_str(raw).unwrap_or_else(|_| json!({ "_raw": raw }));

    Ok(ToolCall {
        id: id.to_owned(),
        name: name.to_owned(),
        arguments,
    })
}

fn parse_usage(usage: Option<&Value>) -> Usage {
    let Some(usage) = usage else {
        return Usage::default();
    };
    let count = |key: &str| usage.get(key).and_then(Value::as_u64).unwrap_or(0) as u32;

    Usage {
        tokens_in: count("prompt_tokens"),
        tokens_out: count("completion_tokens"),
        cost_usd: usage.get("cost").and_then(Value::as_f64).unwrap_or(0.0),
    }
}

fn upstream_message(payload: &Value) -> String {
    payload
        .pointer("/error/message")
        .and_then(Value::as_str)
        .map(str::to_owned)
        .unwrap_or_else(|| payload.to_string().chars().take(300).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::harness::llm::ToolSpec;
    use crate::models::{Effort, ProviderPrefs, ProviderSort};

    fn request() -> ChatRequest {
        ChatRequest {
            model: "openai/gpt-6-luna".into(),
            effort: Some(Effort::Low),
            provider_prefs: ProviderPrefs {
                sort: Some(ProviderSort::Price),
                ..Default::default()
            },
            messages: vec![
                ChatMessage::user("oi"),
                ChatMessage::assistant(
                    None,
                    vec![ToolCall {
                        id: "c1".into(),
                        name: "calculator".into(),
                        arguments: json!({ "expression": "1+1" }),
                    }],
                ),
                ChatMessage::tool("c1", "{\"result\":2}"),
            ],
            tools: vec![ToolSpec {
                name: "calculator".into(),
                description: "conta".into(),
                parameters: json!({ "type": "object" }),
            }],
            allow_tools: true,
            max_tokens: Some(500),
            agent_slug: "operador".into(),
        }
    }

    #[test]
    fn the_body_follows_the_openai_format() {
        let body = build_body(&request(), true);

        assert_eq!(body["tools"][0]["type"], "function");
        assert_eq!(body["tools"][0]["function"]["name"], "calculator");
        assert_eq!(body["tool_choice"], "auto");
        assert_eq!(body["reasoning"]["effort"], "low");
        assert_eq!(body["provider"]["sort"], "price");
        assert_eq!(
            body["messages"][1]["tool_calls"][0]["function"]["arguments"],
            "{\"expression\":\"1+1\"}"
        );
        assert_eq!(body["messages"][2]["tool_call_id"], "c1");
        assert_eq!(body["max_tokens"], 500);
    }

    #[test]
    fn effort_is_left_out_when_the_model_does_not_accept_it() {
        let body = build_body(&request(), false);

        assert!(body.get("reasoning").is_none());
    }

    #[test]
    fn a_tool_call_response_is_parsed_with_usage_and_cost() {
        let payload = json!({
            "model": "openai/gpt-6-luna",
            "provider": "OpenAI",
            "choices": [{
                "finish_reason": "tool_calls",
                "message": { "content": null, "tool_calls": [{
                    "id": "call_1", "type": "function",
                    "function": { "name": "calculator", "arguments": "{\"expression\":\"2*3\"}" }
                }]}
            }],
            "usage": { "prompt_tokens": 120, "completion_tokens": 15, "cost": 0.00002 }
        });

        let response = parse_response(&payload, "x").unwrap();

        assert_eq!(response.finish_reason, "tool_calls");
        assert_eq!(response.tool_calls[0].arguments, json!({ "expression": "2*3" }));
        assert_eq!(response.usage.tokens_in, 120);
        assert_eq!(response.provider.as_deref(), Some("OpenAI"));
        assert!((response.usage.cost_usd - 0.00002).abs() < 1e-12);
    }

    #[test]
    fn broken_arguments_do_not_crash_the_parser() {
        let payload = json!({ "choices": [{ "finish_reason": "tool_calls", "message": { "tool_calls": [
            { "id": "c", "function": { "name": "calculator", "arguments": "{not json" } }
        ]}}]});

        let response = parse_response(&payload, "x").unwrap();

        assert_eq!(response.tool_calls[0].arguments, json!({ "_raw": "{not json" }));
    }

    #[test]
    fn an_error_payload_becomes_an_upstream_error() {
        let payload = json!({ "error": { "message": "No auth credentials found", "code": 401 } });

        assert!(matches!(parse_response(&payload, "x"), Err(LlmError::Upstream(_))));
    }
}
