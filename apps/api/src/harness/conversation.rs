//! Rebuilds the chat with the model from the ledger alone (ADR 0010): `input` → user message,
//! `llm_call` → assistant turn (with its tool calls), `tool_result` → tool message. Resuming a run
//! paused for a human uses only this, which proves the ledger is complete.

use serde_json::Value;

use crate::harness::llm::{ChatMessage, Role, ToolCall};
use crate::harness::tools::tool_message;
use crate::models::{RunStep, StepKind};

pub fn from_steps(steps: &[RunStep]) -> Vec<ChatMessage> {
    steps.iter().filter_map(message_of).collect()
}

fn message_of(step: &RunStep) -> Option<ChatMessage> {
    let payload = &step.payload;

    match step.kind {
        StepKind::Input => Some(ChatMessage::user(text(payload, "text")?)),
        StepKind::LlmCall => Some(ChatMessage::assistant(
            text(payload, "content"),
            serde_json::from_value::<Vec<ToolCall>>(payload["tool_calls"].clone()).unwrap_or_default(),
        )),
        StepKind::ToolResult => Some(ChatMessage::tool(
            text(payload, "tool_call_id")?,
            tool_message(payload["ok"].as_bool().unwrap_or(false), &payload["output"]),
        )),
        _ => None,
    }
}

fn text(payload: &Value, key: &str) -> Option<String> {
    payload.get(key).and_then(Value::as_str).map(str::to_owned)
}

/// Tool calls of the last assistant turn that have no tool result yet, in the order asked.
pub fn pending_calls(messages: &[ChatMessage]) -> Vec<ToolCall> {
    let Some(last_turn) = messages.iter().rposition(|message| message.role == Role::Assistant) else {
        return Vec::new();
    };

    let answered: Vec<&str> = messages[last_turn..]
        .iter()
        .filter_map(|message| message.tool_call_id.as_deref())
        .collect();

    messages[last_turn]
        .tool_calls
        .iter()
        .filter(|call| !answered.contains(&call.id.as_str()))
        .cloned()
        .collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn call(id: &str) -> ToolCall {
        ToolCall {
            id: id.into(),
            name: "calculator".into(),
            arguments: json!({}),
        }
    }

    #[test]
    fn pending_calls_are_the_unanswered_ones_of_the_last_turn() {
        let messages = vec![
            ChatMessage::user("oi"),
            ChatMessage::assistant(None, vec![call("a"), call("b"), call("c")]),
            ChatMessage::tool("a", "{}"),
        ];

        let pending: Vec<String> = pending_calls(&messages).into_iter().map(|call| call.id).collect();

        assert_eq!(pending, vec!["b", "c"]);
    }

    #[test]
    fn nothing_is_pending_without_an_assistant_turn() {
        assert!(pending_calls(&[ChatMessage::user("oi")]).is_empty());
    }
}
