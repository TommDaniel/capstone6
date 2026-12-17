//! Typed payload of each ledger step. The shapes mirror `StepPayloads` in `packages/contracts`
//! exactly; every payload carries a short Portuguese `summary` for the panel's timeline.

use serde::Serialize;
use serde_json::Value;

use crate::harness::guardrails::{Stage, VerdictKind};
use crate::harness::llm::ToolCall;
use crate::models::{Effort, RunMode, RunTrigger, StepKind};

#[derive(Clone, Debug, Serialize)]
#[serde(untagged)]
pub enum StepPayload {
    Input {
        summary: String,
        text: String,
        mode: RunMode,
        trigger: RunTrigger,
    },
    Guardrail {
        summary: String,
        stage: Stage,
        guardrail: String,
        verdict: VerdictKind,
        reason: Option<String>,
    },
    LlmCall {
        summary: String,
        iteration: i32,
        model: String,
        provider: Option<String>,
        effort: Option<Effort>,
        finish_reason: String,
        content: Option<String>,
        tool_calls: Vec<ToolCall>,
        tokens_in: u32,
        tokens_out: u32,
        cost_usd: f64,
    },
    ToolCall {
        summary: String,
        tool_call_id: String,
        tool: String,
        arguments: Value,
        is_sensitive: bool,
    },
    ToolResult {
        summary: String,
        tool_call_id: String,
        tool: String,
        ok: bool,
        output: Value,
        truncated: bool,
    },
    Routing {
        summary: String,
        router: String,
        chosen: String,
        confidence: Option<f64>,
        options: Vec<String>,
        fallback_reason: Option<String>,
    },
    Approval {
        summary: String,
        approval_id: i64,
        tool: String,
        decision: String,
        reason: Option<String>,
    },
    Handoff {
        summary: String,
        to_agent: String,
        child_run_id: i64,
        task: String,
        trigger: RunTrigger,
    },
    Output {
        summary: String,
        text: String,
    },
    Error {
        summary: String,
        message: String,
        limit: Option<String>,
    },
}

impl StepPayload {
    pub fn kind(&self) -> StepKind {
        match self {
            StepPayload::Input { .. } => StepKind::Input,
            StepPayload::Guardrail { .. } => StepKind::Guardrail,
            StepPayload::LlmCall { .. } => StepKind::LlmCall,
            StepPayload::ToolCall { .. } => StepKind::ToolCall,
            StepPayload::ToolResult { .. } => StepKind::ToolResult,
            StepPayload::Routing { .. } => StepKind::Routing,
            StepPayload::Approval { .. } => StepKind::Approval,
            StepPayload::Handoff { .. } => StepKind::Handoff,
            StepPayload::Output { .. } => StepKind::Output,
            StepPayload::Error { .. } => StepKind::Error,
        }
    }

    pub fn summary(&self) -> &str {
        match self {
            StepPayload::Input { summary, .. }
            | StepPayload::Guardrail { summary, .. }
            | StepPayload::LlmCall { summary, .. }
            | StepPayload::ToolCall { summary, .. }
            | StepPayload::ToolResult { summary, .. }
            | StepPayload::Routing { summary, .. }
            | StepPayload::Approval { summary, .. }
            | StepPayload::Handoff { summary, .. }
            | StepPayload::Output { summary, .. }
            | StepPayload::Error { summary, .. } => summary,
        }
    }

    pub fn error(message: impl Into<String>, limit: Option<&str>) -> Self {
        let message = message.into();
        let summary = match limit {
            Some(limit) => format!("Limite atingido ({}): run encerrado", limit_label(limit)),
            None => format!("Erro: {}", shorten(&message, 90)),
        };

        StepPayload::Error {
            summary,
            message,
            limit: limit.map(str::to_owned),
        }
    }
}

pub fn limit_label(limit: &str) -> &'static str {
    match limit {
        "iterations" => "iterações",
        "tokens" => "tokens de saída",
        "time" => "tempo de parede",
        "tool_calls" => "número de tool calls",
        _ => "limite",
    }
}

/// Cuts text for one-line summaries without splitting a UTF-8 character.
pub fn shorten(text: &str, max_chars: usize) -> String {
    let single_line = text.split_whitespace().collect::<Vec<_>>().join(" ");

    if single_line.chars().count() <= max_chars {
        return single_line;
    }

    let cut: String = single_line.chars().take(max_chars).collect();

    format!("{}…", cut.trim_end())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_payload_serializes_flat_like_the_contract() {
        let payload = StepPayload::Output {
            summary: "Resposta final".into(),
            text: "87".into(),
        };

        assert_eq!(
            serde_json::to_value(&payload).unwrap(),
            json!({ "summary": "Resposta final", "text": "87" })
        );
        assert_eq!(payload.kind(), StepKind::Output);
    }

    #[test]
    fn a_limit_error_names_the_limit() {
        let payload = StepPayload::error("teto de 8 iterações", Some("iterations"));

        assert_eq!(
            serde_json::to_value(&payload).unwrap(),
            json!({ "summary": "Limite atingido (iterações): run encerrado", "message": "teto de 8 iterações", "limit": "iterations" })
        );
    }

    #[test]
    fn shorten_keeps_characters_whole() {
        assert_eq!(shorten("ação   rápida", 20), "ação rápida");
        assert_eq!(shorten("abcdefghij", 4), "abcd…");
    }
}
