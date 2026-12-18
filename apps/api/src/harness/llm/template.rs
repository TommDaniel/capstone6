//! Placeholders of the scripted scenarios (ADR 0011). They read only what a real model would see in
//! the request (the system prompt, the conversation, the last tool result), so a scripted answer
//! that quotes a document or a fact proves the harness put it in the context.
//!
//! | Placeholder | Value |
//! |---|---|
//! | `{{agent}}` / `{{input}}` | agent slug / the current user message |
//! | `{{query}}` | the current message without the scenario trigger |
//! | `{{tool.<path>}}` | a field of the last tool output (`tool.hits.0.source`) |
//! | `{{facts}}` / `{{facts.N}}` | facts recalled into the system prompt (joined / the Nth) |
//! | `{{previous_user}}` / `{{previous_answer}}` | the earlier exchange (soft memory) |
//!
//! A placeholder with no value makes the whole text unresolved, so the turn plays its
//! `content_if_unresolved` instead (e.g. "nothing found in the knowledge base").

use std::sync::LazyLock;

use regex::{Captures, Regex};
use serde_json::Value;

use super::{ChatMessage, Role};

/// Heading of the facts section in the system prompt (see `ContextBuilder::facts_section`).
const FACTS_HEADING: &str = "## Fatos que você aprendeu antes";

static PLACEHOLDER: LazyLock<Option<Regex>> =
    LazyLock::new(|| Regex::new(r"\{\{([a-z_]+(?:\.[A-Za-z0-9_]+)*)\}\}").ok());

pub struct Scope {
    agent: String,
    input: String,
    query: String,
    last_tool: Option<Value>,
    facts: Vec<String>,
    previous_user: Option<String>,
    previous_answer: Option<String>,
}

impl Scope {
    pub fn new(agent: &str, trigger: Option<&str>, messages: &[ChatMessage]) -> Self {
        let current = messages.iter().rposition(|message| message.role == Role::User);
        let input = current
            .and_then(|index| messages[index].content.clone())
            .unwrap_or_default();
        let earlier = &messages[..current.unwrap_or(0)];

        Self {
            agent: agent.to_owned(),
            query: trigger.map_or(input.clone(), |trigger| {
                input.replacen(trigger, "", 1).trim().to_owned()
            }),
            input,
            last_tool: last_tool_output(messages),
            facts: facts_of(messages),
            previous_user: last_content(earlier, Role::User),
            previous_answer: last_content(earlier, Role::Assistant),
        }
    }

    pub fn input(&self) -> &str {
        &self.input
    }

    fn resolve(&self, key: &str) -> Option<String> {
        let (head, path) = key.split_once('.').unwrap_or((key, ""));

        match head {
            "agent" => Some(self.agent.clone()),
            "input" => Some(self.input.clone()),
            "query" => Some(self.query.clone()),
            "tool" => self.last_tool.as_ref().and_then(|output| lookup(output, path)),
            "facts" => self.fact(path),
            "previous_user" => self.previous_user.clone(),
            "previous_answer" => self.previous_answer.clone(),
            _ => None,
        }
    }

    fn fact(&self, index: &str) -> Option<String> {
        if index.is_empty() {
            return (!self.facts.is_empty()).then(|| self.facts.join("; "));
        }

        self.facts.get(index.parse::<usize>().ok()?).cloned()
    }

    /// The text with every placeholder filled, or `None` when one has no value.
    pub fn render(&self, text: &str) -> Option<String> {
        let pattern = PLACEHOLDER.as_ref()?;
        let mut missing = false;

        let rendered = pattern.replace_all(text, |captures: &Captures| {
            self.resolve(&captures[1]).unwrap_or_else(|| {
                missing = true;
                String::new()
            })
        });

        (!missing).then(|| rendered.into_owned())
    }

    /// Every string inside a JSON value rendered (tool arguments); unresolved ones are left as written.
    pub fn render_value(&self, value: &Value) -> Value {
        match value {
            Value::String(text) => Value::String(self.render(text).unwrap_or_else(|| text.clone())),
            Value::Array(items) => Value::Array(items.iter().map(|item| self.render_value(item)).collect()),
            Value::Object(fields) => Value::Object(
                fields
                    .iter()
                    .map(|(key, item)| (key.clone(), self.render_value(item)))
                    .collect(),
            ),
            other => other.clone(),
        }
    }
}

/// `output` of the last message when it is a tool result (`{"ok": .., "output": ..}`).
fn last_tool_output(messages: &[ChatMessage]) -> Option<Value> {
    let last = messages.last().filter(|message| message.role == Role::Tool)?;
    let result: Value = serde_json::from_str(last.content.as_deref()?).ok()?;

    result.get("output").cloned()
}

fn lookup(value: &Value, path: &str) -> Option<String> {
    let found =
        path.split('.')
            .filter(|segment| !segment.is_empty())
            .try_fold(value, |current, segment| match segment.parse::<usize>() {
                Ok(index) => current.get(index),
                Err(_) => current.get(segment),
            })?;

    match found {
        Value::String(text) => Some(text.clone()),
        Value::Null => None,
        other => Some(other.to_string()),
    }
}

/// The bullet lines of the facts section of the system prompt.
fn facts_of(messages: &[ChatMessage]) -> Vec<String> {
    let Some(system) = messages
        .iter()
        .find(|message| message.role == Role::System)
        .and_then(|message| message.content.as_deref())
    else {
        return Vec::new();
    };

    let Some((_, section)) = system.split_once(FACTS_HEADING) else {
        return Vec::new();
    };

    section
        .lines()
        .skip(1)
        .map_while(|line| line.strip_prefix("- "))
        .map(str::to_owned)
        .collect()
}

fn last_content(messages: &[ChatMessage], role: Role) -> Option<String> {
    messages
        .iter()
        .rev()
        .filter(|message| message.role == role)
        .find_map(|message| message.content.clone().filter(|text| !text.trim().is_empty()))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn scope(messages: &[ChatMessage]) -> Scope {
        Scope::new("pesquisador", Some("#rag"), messages)
    }

    #[test]
    fn query_is_the_input_without_the_trigger() {
        let scope = scope(&[ChatMessage::user("#rag qual o prazo de reembolso?")]);

        assert_eq!(scope.render("{{query}}").as_deref(), Some("qual o prazo de reembolso?"));
        assert_eq!(
            scope.render("{{agent}}: {{input}}").as_deref(),
            Some("pesquisador: #rag qual o prazo de reembolso?")
        );
    }

    #[test]
    fn tool_paths_read_the_last_tool_output() {
        let output = json!({ "ok": true, "output": { "hits": [{ "source": "politica.md", "score": 0.8 }] } });
        let scope = scope(&[
            ChatMessage::user("#rag x"),
            ChatMessage::assistant(None, vec![]),
            ChatMessage::tool("call_1", output.to_string()),
        ]);

        assert_eq!(
            scope
                .render("[{{tool.hits.0.source}}] {{tool.hits.0.score}}")
                .as_deref(),
            Some("[politica.md] 0.8")
        );
        assert_eq!(scope.render("{{tool.hits.1.source}}"), None);
    }

    #[test]
    fn facts_come_from_the_system_prompt() {
        let system =
            format!("Você é X.\n\n{FACTS_HEADING}\n- o deploy é às sextas\n- o time usa Rust\n\n## Outra seção");
        let scope = scope(&[ChatMessage::system(system), ChatMessage::user("#recordar")]);

        assert_eq!(
            scope.render("{{facts}}").as_deref(),
            Some("o deploy é às sextas; o time usa Rust")
        );
        assert_eq!(scope.render("{{facts.1}}").as_deref(), Some("o time usa Rust"));
        assert_eq!(
            Scope::new("x", None, &[ChatMessage::user("oi")]).render("{{facts}}"),
            None
        );
    }

    #[test]
    fn the_previous_exchange_is_what_came_before_the_current_message() {
        let scope = scope(&[
            ChatMessage::user("qual o prazo?"),
            ChatMessage::assistant(Some("30 dias".into()), vec![]),
            ChatMessage::user("#continuar"),
        ]);

        assert_eq!(scope.input(), "#continuar");
        assert_eq!(
            scope.render("{{previous_user}} → {{previous_answer}}").as_deref(),
            Some("qual o prazo? → 30 dias")
        );
        assert_eq!(
            Scope::new("x", None, &[ChatMessage::user("oi")]).render("{{previous_user}}"),
            None
        );
    }

    #[test]
    fn arguments_are_rendered_recursively() {
        let scope = scope(&[ChatMessage::user("#rag deploy")]);

        assert_eq!(
            scope.render_value(&json!({ "query": "{{query}}", "top_k": 3, "tags": ["{{agent}}"] })),
            json!({ "query": "deploy", "top_k": 3, "tags": ["pesquisador"] })
        );
    }
}
