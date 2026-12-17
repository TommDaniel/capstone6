use async_trait::async_trait;
use laravel::model::create;
use serde_json::{Value, json};

use super::{Tool, ToolContext, ToolError};
use crate::models::{Ticket, TicketPriority};

/// Opens a ticket in the (simulated) ticketing system. It changes the outside world, so it is
/// sensitive: the harness only calls `execute` after a human approved the exact arguments.
pub struct CreateTicket;

#[async_trait]
impl Tool for CreateTicket {
    fn name(&self) -> &'static str {
        "create_ticket"
    }

    fn description(&self) -> &'static str {
        "Abre um ticket para uma equipe. Ação sensível: exige aprovação humana antes de executar."
    }

    fn input_schema(&self) -> Value {
        json!({
            "type": "object",
            "properties": {
                "title": { "type": "string", "minLength": 5, "maxLength": 200 },
                "body": { "type": "string", "minLength": 1, "maxLength": 5000 },
                "priority": { "type": "string", "enum": ["low", "medium", "high", "urgent"] }
            },
            "required": ["title", "body"],
            "additionalProperties": false
        })
    }

    fn is_sensitive(&self) -> bool {
        true
    }

    async fn execute(&self, arguments: &Value, context: &ToolContext<'_>) -> Result<Value, ToolError> {
        let priority: TicketPriority =
            serde_json::from_value(arguments.get("priority").cloned().unwrap_or(json!("medium")))
                .map_err(|_| ToolError::new("prioridade inválida"))?;

        let ticket = create!(Ticket {
            title: arguments["title"].as_str().unwrap_or_default(),
            body: arguments["body"].as_str().unwrap_or_default(),
            priority,
            created_by_run_id: context.run.id,
        })
        .await?;

        Ok(json!({
            "ticket_id": ticket.id,
            "title": ticket.title,
            "priority": ticket.priority,
            "status": "aberto",
        }))
    }
}
