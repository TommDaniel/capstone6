//! Memory and RAG tools. They are registered now (so agents can be configured with them and the
//! panel lists them) but only come alive in phase 3; until then they answer with a structured
//! "not available yet" result instead of failing the run.

use async_trait::async_trait;
use serde_json::{Value, json};

use super::{Tool, ToolContext, ToolError};

fn not_yet(tool: &str) -> Value {
    json!({
        "available": false,
        "tool": tool,
        "message": "Disponível na fase 3 (memória e RAG). Responda com o que você já sabe e diga que a base ainda não está ativa.",
    })
}

pub struct SearchKnowledge;

#[async_trait]
impl Tool for SearchKnowledge {
    fn name(&self) -> &'static str {
        "search_knowledge"
    }

    fn description(&self) -> &'static str {
        "Busca trechos relevantes na base de conhecimento interna (RAG) e devolve fonte e trecho."
    }

    fn input_schema(&self) -> Value {
        json!({
            "type": "object",
            "properties": {
                "query": { "type": "string", "minLength": 2, "maxLength": 500 },
                "top_k": { "type": "integer", "minimum": 1, "maximum": 8 }
            },
            "required": ["query"],
            "additionalProperties": false
        })
    }

    async fn execute(&self, _arguments: &Value, _context: &ToolContext<'_>) -> Result<Value, ToolError> {
        Ok(not_yet(self.name()))
    }
}

pub struct RememberFact;

#[async_trait]
impl Tool for RememberFact {
    fn name(&self) -> &'static str {
        "remember_fact"
    }

    fn description(&self) -> &'static str {
        "Guarda um fato estável e útil na memória de longo prazo do agente."
    }

    fn input_schema(&self) -> Value {
        json!({
            "type": "object",
            "properties": {
                "fact": { "type": "string", "minLength": 5, "maxLength": 1000 }
            },
            "required": ["fact"],
            "additionalProperties": false
        })
    }

    async fn execute(&self, _arguments: &Value, _context: &ToolContext<'_>) -> Result<Value, ToolError> {
        Ok(not_yet(self.name()))
    }
}

pub struct RecallMemory;

#[async_trait]
impl Tool for RecallMemory {
    fn name(&self) -> &'static str {
        "recall_memory"
    }

    fn description(&self) -> &'static str {
        "Recupera fatos guardados antes na memória de longo prazo, por similaridade com a consulta."
    }

    fn input_schema(&self) -> Value {
        json!({
            "type": "object",
            "properties": {
                "query": { "type": "string", "minLength": 2, "maxLength": 500 }
            },
            "required": ["query"],
            "additionalProperties": false
        })
    }

    async fn execute(&self, _arguments: &Value, _context: &ToolContext<'_>) -> Result<Value, ToolError> {
        Ok(not_yet(self.name()))
    }
}
