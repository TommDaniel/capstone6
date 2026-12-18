//! Tools as Commands in a Registry: each tool is an object with a name, a JSON Schema, a
//! sensitivity flag and `execute`. The loop never names a specific tool, so adding one means
//! writing a struct and registering it here (open/closed).

mod calculator;
mod delegate;
mod fetch_url;
mod github;
mod knowledge;
pub mod schema;
mod ticket;

use std::sync::LazyLock;

use async_trait::async_trait;
use serde::Serialize;
use serde_json::{Value, json};

pub use calculator::{Calculator, evaluate};
pub use delegate::DelegateToAgent;
pub use fetch_url::{FetchUrl, check_url, is_private};
pub use github::GithubSearchIssues;
pub use knowledge::{RecallMemory, RememberFact, SearchKnowledge, recall_step};
pub use ticket::CreateTicket;

use crate::harness::Harness;
use crate::harness::llm::ToolSpec;
use crate::harness::settings::HarnessSettings;
use crate::models::{Agent, Run};

/// What a tool may use while running: the calling run and agent, the settings, and the harness
/// itself (only `delegate_to_agent` needs it, to run the child run).
pub struct ToolContext<'a> {
    pub run: &'a Run,
    pub agent: &'a Agent,
    pub settings: &'a HarnessSettings,
    pub harness: &'a Harness,
}

/// A tool failure goes back to the model as `ok: false`; it never brings the run down.
#[derive(Clone, Debug, PartialEq)]
pub struct ToolError {
    pub message: String,
}

impl ToolError {
    pub fn new(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
        }
    }
}

impl From<laravel::Error> for ToolError {
    fn from(error: laravel::Error) -> Self {
        Self::new(error.to_string())
    }
}

#[async_trait]
pub trait Tool: Send + Sync {
    fn name(&self) -> &'static str;

    fn description(&self) -> &'static str;

    fn input_schema(&self) -> Value;

    /// Sensitive tools pause the run for a human decision (HITL) before `execute` runs.
    fn is_sensitive(&self) -> bool {
        false
    }

    async fn execute(&self, arguments: &Value, context: &ToolContext<'_>) -> Result<Value, ToolError>;
}

#[derive(Clone, Debug, Serialize)]
pub struct ToolInfo {
    pub name: &'static str,
    pub description: &'static str,
    pub is_sensitive: bool,
    pub input_schema: Value,
}

pub struct ToolRegistry {
    tools: Vec<Box<dyn Tool>>,
}

/// The single source of truth of the tools an agent may be granted.
pub static REGISTRY: LazyLock<ToolRegistry> = LazyLock::new(ToolRegistry::standard);

impl ToolRegistry {
    pub fn standard() -> Self {
        Self {
            tools: vec![
                Box::new(DelegateToAgent),
                Box::new(RecallMemory),
                Box::new(SearchKnowledge),
                Box::new(FetchUrl),
                Box::new(RememberFact),
                Box::new(Calculator),
                Box::new(GithubSearchIssues),
                Box::new(CreateTicket),
            ],
        }
    }

    pub fn get(&self, name: &str) -> Option<&dyn Tool> {
        self.tools.iter().find(|tool| tool.name() == name).map(Box::as_ref)
    }

    pub fn has(&self, name: &str) -> bool {
        self.get(name).is_some()
    }

    pub fn names(&self) -> Vec<&'static str> {
        self.tools.iter().map(|tool| tool.name()).collect()
    }

    pub fn infos(&self) -> Vec<ToolInfo> {
        self.tools
            .iter()
            .map(|tool| ToolInfo {
                name: tool.name(),
                description: tool.description(),
                is_sensitive: tool.is_sensitive(),
                input_schema: tool.input_schema(),
            })
            .collect()
    }

    /// The tool list sent to the model: only what the agent was granted.
    pub fn specs_for(&self, granted: &[String]) -> Vec<ToolSpec> {
        self.tools
            .iter()
            .filter(|tool| granted.iter().any(|name| name == tool.name()))
            .map(|tool| ToolSpec {
                name: tool.name().to_owned(),
                description: tool.description().to_owned(),
                parameters: tool.input_schema(),
            })
            .collect()
    }
}

/// Large tool outputs are cut to keep the context (and cost) bounded; the cut is flagged.
pub fn truncate_output(output: Value, max_chars: usize) -> (Value, bool) {
    let serialized = output.to_string();

    if serialized.chars().count() <= max_chars {
        return (output, false);
    }

    let cut: String = serialized.chars().take(max_chars).collect();

    (
        json!(format!(
            "{cut}… [truncado: {} caracteres no total]",
            serialized.chars().count()
        )),
        true,
    )
}

/// The `role: "tool"` message content (also how the ledger rebuilds the conversation).
pub fn tool_message(ok: bool, output: &Value) -> String {
    json!({ "ok": ok, "output": output }).to_string()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn the_registry_lists_the_eight_tools() {
        assert_eq!(
            REGISTRY.names(),
            vec![
                "delegate_to_agent",
                "recall_memory",
                "search_knowledge",
                "fetch_url",
                "remember_fact",
                "calculator",
                "github_search_issues",
                "create_ticket"
            ]
        );
    }

    #[test]
    fn only_create_ticket_is_sensitive() {
        let sensitive: Vec<&str> = REGISTRY
            .infos()
            .iter()
            .filter(|tool| tool.is_sensitive)
            .map(|tool| tool.name)
            .collect();

        assert_eq!(sensitive, vec!["create_ticket"]);
    }

    #[test]
    fn every_schema_is_a_closed_object() {
        for info in REGISTRY.infos() {
            assert_eq!(info.input_schema["type"], "object", "{}", info.name);
            assert_eq!(info.input_schema["additionalProperties"], false, "{}", info.name);
        }
    }

    #[test]
    fn an_agent_only_sees_its_own_tools() {
        let specs = REGISTRY.specs_for(&["calculator".to_owned(), "inexistente".to_owned()]);

        assert_eq!(specs.len(), 1);
        assert_eq!(specs[0].name, "calculator");
    }

    #[test]
    fn schemas_reject_bad_arguments() {
        let calculator = REGISTRY.get("calculator").unwrap();

        assert!(schema::validate(&calculator.input_schema(), &json!({ "expression": "1+1" })).is_ok());
        assert!(schema::validate(&calculator.input_schema(), &json!({ "expr": "1+1" })).is_err());
        assert!(schema::validate(&calculator.input_schema(), &json!({ "expression": 7 })).is_err());
    }

    #[test]
    fn long_outputs_are_truncated_and_flagged() {
        let (output, truncated) = truncate_output(json!({ "text": "x".repeat(100) }), 20);

        assert!(truncated);
        assert!(output.as_str().unwrap().contains("[truncado"));

        let (output, truncated) = truncate_output(json!({ "ok": 1 }), 20);
        assert!(!truncated);
        assert_eq!(output, json!({ "ok": 1 }));
    }
}
