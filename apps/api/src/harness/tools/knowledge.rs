//! Memory and RAG tools (ARQUITETURA §4). Besides their `tool_result`, each one records what it
//! looked up or kept as a `retrieval` or `memory` step, so the timeline shows the evidence used.

use async_trait::async_trait;
use serde_json::{Value, json};

use super::{Tool, ToolContext, ToolError};
use crate::harness::steps::{MemoryOperation, RetrievalHit, StepPayload, shorten};
use crate::knowledge::documents::{self, KnowledgeHit};
use crate::knowledge::memories::{self, Remembered};

const DEFAULT_TOP_K: usize = 4;
const RECALL_LIMIT: i64 = 5;

fn text_argument<'a>(arguments: &'a Value, key: &str) -> Result<&'a str, ToolError> {
    arguments[key]
        .as_str()
        .ok_or_else(|| ToolError::new(format!("argumento `{key}` ausente")))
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

    async fn execute(&self, arguments: &Value, context: &ToolContext<'_>) -> Result<Value, ToolError> {
        let query = text_argument(arguments, "query")?;
        let top_k = arguments["top_k"]
            .as_u64()
            .map_or(DEFAULT_TOP_K, |value| value as usize);

        let hits = documents::search(context.harness.embedder.as_ref(), query, top_k).await?;
        context
            .harness
            .bus
            .step(context.run.id, retrieval_step(query, &hits))
            .await?;

        Ok(search_output(query, hits))
    }
}

fn retrieval_step(query: &str, hits: &[KnowledgeHit]) -> StepPayload {
    let summary = match hits.first() {
        Some(best) => format!(
            "RAG: {} trecho(s) para \"{}\" (melhor: {}, score {:.2})",
            hits.len(),
            shorten(query, 40),
            best.document,
            best.score
        ),
        None => format!("RAG: nada encontrado para \"{}\"", shorten(query, 50)),
    };

    StepPayload::Retrieval {
        summary,
        query: query.to_owned(),
        hits: hits
            .iter()
            .map(|hit| RetrievalHit {
                document: hit.document.clone(),
                chunk_id: hit.chunk_id,
                score: hit.score,
                excerpt: shorten(&hit.excerpt, 200),
            })
            .collect(),
    }
}

fn search_output(query: &str, hits: Vec<KnowledgeHit>) -> Value {
    if hits.is_empty() {
        return json!({
            "query": query,
            "hits": [],
            "message": "Nada encontrado na base de conhecimento. Diga que a base não tem essa informação.",
        });
    }

    let hits: Vec<Value> = hits
        .into_iter()
        .map(|hit| {
            json!({
                "document": hit.document,
                "source": hit.source,
                "chunk_id": hit.chunk_id,
                "score": hit.score,
                "excerpt": hit.excerpt,
            })
        })
        .collect();

    json!({ "query": query, "hits": hits })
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

    async fn execute(&self, arguments: &Value, context: &ToolContext<'_>) -> Result<Value, ToolError> {
        let fact = text_argument(arguments, "fact")?;

        let outcome = memories::remember(
            context.harness.embedder.as_ref(),
            context.agent.id,
            fact,
            Some(context.run.id),
        )
        .await?;
        context
            .harness
            .bus
            .step(context.run.id, remember_step(&outcome))
            .await?;

        Ok(remember_output(outcome))
    }
}

fn remember_step(outcome: &Remembered) -> StepPayload {
    let (summary, content) = match outcome {
        Remembered::Stored { content, .. } => (format!("Memória: fato guardado: {}", shorten(content, 70)), content),
        Remembered::Duplicate { id, content } => {
            (format!("Memória: fato já conhecido (#{id}), nada duplicado"), content)
        }
    };

    StepPayload::Memory {
        summary,
        operation: MemoryOperation::Remember,
        items: vec![content.clone()],
    }
}

fn remember_output(outcome: Remembered) -> Value {
    match outcome {
        Remembered::Stored { id, content } => json!({ "saved": true, "memory_id": id, "fact": content }),
        Remembered::Duplicate { id, content } => json!({
            "saved": false,
            "duplicate_of": id,
            "fact": content,
            "message": "Esse fato já estava na memória; nada foi duplicado.",
        }),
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

    async fn execute(&self, arguments: &Value, context: &ToolContext<'_>) -> Result<Value, ToolError> {
        let query = text_argument(arguments, "query")?;

        let facts = memories::recall(context.harness.embedder.as_ref(), context.agent.id, query, RECALL_LIMIT).await?;
        let items: Vec<String> = facts.iter().map(|fact| fact.content.clone()).collect();
        context.harness.bus.step(context.run.id, recall_step(&items)).await?;

        Ok(json!({ "query": query, "facts": facts }))
    }
}

/// The `memory/recall` step, shared by the tool and the automatic recall at the start of a run.
pub fn recall_step(items: &[String]) -> StepPayload {
    let summary = match items.len() {
        0 => "Memória: nenhum fato relevante lembrado".to_owned(),
        count => format!("Memória: {count} fato(s) lembrado(s): {}", shorten(&items[0], 60)),
    };

    StepPayload::Memory {
        summary,
        operation: MemoryOperation::Recall,
        items: items.to_vec(),
    }
}
