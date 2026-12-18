//! `LlmProvider` (Strategy): the loop talks to "an LLM" without knowing whether it is OpenRouter
//! or the scripted one used by tests and the keyless demo (ADR 0008, ADR 0011).

mod openrouter;
mod scripted;
mod template;

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub use openrouter::OpenRouterProvider;
pub use scripted::ScriptedProvider;

use crate::models::{Effort, ProviderPrefs};

/// One chat message in the OpenAI/OpenRouter format.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: Role,
    #[serde(default)]
    pub content: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tool_calls: Vec<ToolCall>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_call_id: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    System,
    User,
    Assistant,
    Tool,
}

impl ChatMessage {
    pub fn system(text: impl Into<String>) -> Self {
        Self::plain(Role::System, text)
    }

    pub fn user(text: impl Into<String>) -> Self {
        Self::plain(Role::User, text)
    }

    pub fn assistant(content: Option<String>, tool_calls: Vec<ToolCall>) -> Self {
        Self {
            role: Role::Assistant,
            content,
            tool_calls,
            tool_call_id: None,
        }
    }

    pub fn tool(tool_call_id: impl Into<String>, content: impl Into<String>) -> Self {
        Self {
            role: Role::Tool,
            content: Some(content.into()),
            tool_calls: Vec::new(),
            tool_call_id: Some(tool_call_id.into()),
        }
    }

    fn plain(role: Role, text: impl Into<String>) -> Self {
        Self {
            role,
            content: Some(text.into()),
            tool_calls: Vec::new(),
            tool_call_id: None,
        }
    }
}

/// A tool call the model asked for. `arguments` is already parsed (OpenRouter sends a JSON string).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ToolCall {
    pub id: String,
    pub name: String,
    pub arguments: Value,
}

/// What the harness hands to a tool-capable model.
#[derive(Clone, Debug, Serialize)]
pub struct ToolSpec {
    pub name: String,
    pub description: String,
    pub parameters: Value,
}

#[derive(Clone, Debug)]
pub struct ChatRequest {
    pub model: String,
    pub effort: Option<Effort>,
    pub provider_prefs: ProviderPrefs,
    pub messages: Vec<ChatMessage>,
    pub tools: Vec<ToolSpec>,
    /// `false` sends `tool_choice: "none"` (the final call of a single-shot run).
    pub allow_tools: bool,
    pub max_tokens: Option<u32>,
    /// Used only by the scripted provider to pick a scenario.
    pub agent_slug: String,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Usage {
    pub tokens_in: u32,
    pub tokens_out: u32,
    pub cost_usd: f64,
}

/// Side calls (JEV, the LLM router) add their usage to the call that needed them.
impl std::ops::Add for Usage {
    type Output = Usage;

    fn add(self, other: Usage) -> Usage {
        Usage {
            tokens_in: self.tokens_in + other.tokens_in,
            tokens_out: self.tokens_out + other.tokens_out,
            cost_usd: self.cost_usd + other.cost_usd,
        }
    }
}

#[derive(Clone, Debug)]
pub struct ChatResponse {
    pub content: Option<String>,
    pub tool_calls: Vec<ToolCall>,
    pub finish_reason: String,
    pub usage: Usage,
    /// Upstream provider that served the request (OpenRouter's `provider` field).
    pub provider: Option<String>,
    pub model: String,
    /// The `reasoning.effort` actually sent (None when the model does not accept the requested one).
    pub effort: Option<Effort>,
}

impl ChatResponse {
    pub fn wants_tools(&self) -> bool {
        !self.tool_calls.is_empty()
    }
}

#[derive(Debug, thiserror::Error)]
pub enum LlmError {
    #[error("falha ao chamar o provedor de LLM: {0}")]
    Transport(String),
    #[error("o provedor de LLM respondeu com erro: {0}")]
    Upstream(String),
    #[error("resposta do LLM em formato inesperado: {0}")]
    Malformed(String),
    #[error("nenhum cenário roteirizado para o agente {0}")]
    NoScenario(String),
}

#[async_trait]
pub trait LlmProvider: Send + Sync {
    fn name(&self) -> &'static str;

    async fn complete(&self, request: &ChatRequest) -> Result<ChatResponse, LlmError>;
}
