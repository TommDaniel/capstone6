use async_trait::async_trait;
use serde_json::{Value, json};

use super::{Tool, ToolContext, ToolError};

/// Hands a subtask to another agent (handoff). The harness asks the `AgentRouter` first (step
/// `routing`), then runs the child run synchronously and returns its answer as this tool's result.
pub struct DelegateToAgent;

#[async_trait]
impl Tool for DelegateToAgent {
    fn name(&self) -> &'static str {
        "delegate_to_agent"
    }

    fn description(&self) -> &'static str {
        "Delega uma subtarefa a um agente especialista e devolve a resposta dele. Informe a tarefa completa: o especialista não vê esta conversa."
    }

    fn input_schema(&self) -> Value {
        json!({
            "type": "object",
            "properties": {
                "agent": { "type": "string", "description": "slug do agente sugerido (ex.: operador, pesquisador)", "maxLength": 80 },
                "task": { "type": "string", "description": "a subtarefa, completa e autoexplicativa", "minLength": 3, "maxLength": 4000 }
            },
            "required": ["task"],
            "additionalProperties": false
        })
    }

    async fn execute(&self, arguments: &Value, context: &ToolContext<'_>) -> Result<Value, ToolError> {
        let task = arguments["task"].as_str().unwrap_or_default();
        let hint = arguments["agent"].as_str();

        context.harness.delegate(context.run, context.agent, hint, task).await
    }
}
