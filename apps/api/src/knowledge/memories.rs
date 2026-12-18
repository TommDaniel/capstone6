//! Hard (long-term) memory: facts an agent keeps between runs (ARQUITETURA §4). Facts are masked
//! (PII and secrets) BEFORE they are embedded or stored, deduplicated by similarity, and recalled by
//! similarity with the run's input.

use laravel::db::{self, Vector};
use laravel::model::create;
use laravel::time::Timestamp;
use serde::Serialize;

use super::embedder::{Embedder, embed_one};
use crate::harness::guardrails::redact;
use crate::models::Memory;

/// Two facts at least this similar are the same fact said twice: the second is not stored. Measured
/// with the real model: a paraphrase scores ~0.95, while "às sextas" vs "às segundas" (a different
/// fact!) scores ~0.89, so the bar sits above that.
pub const DUPLICATE_SIMILARITY: f64 = 0.92;
/// Facts injected automatically at the start of a run (small on purpose: context is expensive).
pub const AUTO_RECALL_LIMIT: i64 = 3;
/// Facts below this similarity with the input are not worth the context. With the real model,
/// unrelated sentences score 0.05–0.2 and related ones 0.5+.
pub const MIN_RECALL_SIMILARITY: f64 = 0.3;

/// `Memory` in the contract.
#[derive(Debug, Serialize, db::FromRow)]
pub struct MemoryResource {
    pub id: i64,
    pub agent_slug: String,
    pub content: String,
    pub source_run_id: Option<i64>,
    pub created_at: Timestamp,
}

#[derive(Clone, Debug, PartialEq, Serialize, db::FromRow)]
pub struct RecalledFact {
    pub id: i64,
    pub content: String,
    pub similarity: f64,
}

#[derive(Debug, PartialEq)]
pub enum Remembered {
    Stored { id: i64, content: String },
    Duplicate { id: i64, content: String },
}

/// Masks, deduplicates and stores a fact for an agent.
pub async fn remember(
    embedder: &dyn Embedder,
    agent_id: i64,
    fact: &str,
    source_run_id: Option<i64>,
) -> laravel::Result<Remembered> {
    let content = redact(fact.trim());
    let vector = embed_one(embedder, &content).await?;

    if let Some(twin) = nearest(agent_id, &vector, 1).await?.into_iter().next()
        && twin.similarity >= DUPLICATE_SIMILARITY
    {
        return Ok(Remembered::Duplicate {
            id: twin.id,
            content: twin.content,
        });
    }

    let memory = create!(Memory {
        agent_id,
        content: &content,
        embedding: Some(Vector::from(vector)),
        source_run_id,
    })
    .await?;

    Ok(Remembered::Stored { id: memory.id, content })
}

/// The agent's facts most similar to `query`, best first, above `MIN_RECALL_SIMILARITY`.
pub async fn recall(
    embedder: &dyn Embedder,
    agent_id: i64,
    query: &str,
    limit: i64,
) -> laravel::Result<Vec<RecalledFact>> {
    let vector = embed_one(embedder, query).await?;
    let facts = nearest(agent_id, &vector, limit).await?;

    Ok(facts
        .into_iter()
        .filter(|fact| fact.similarity >= MIN_RECALL_SIMILARITY)
        .collect())
}

async fn nearest(agent_id: i64, vector: &[f32], limit: i64) -> laravel::Result<Vec<RecalledFact>> {
    let vector = Vector::from(vector.to_vec());

    db::query!(
        "SELECT id, content, round((1 - (embedding <=> {vector}))::numeric, 3)::float8 AS similarity
         FROM memories
         WHERE agent_id = {agent_id} AND embedding IS NOT NULL
         ORDER BY embedding <=> {vector}, id
         LIMIT {limit}"
    )
    .select_as()
    .await
}

/// Newest first, optionally only one agent's.
pub async fn list(agent_slug: Option<&str>) -> laravel::Result<Vec<MemoryResource>> {
    let slug = agent_slug.unwrap_or_default();

    db::query!(
        "SELECT m.id, a.slug AS agent_slug, m.content, m.source_run_id, m.created_at
         FROM memories m JOIN agents a ON a.id = m.agent_id
         WHERE ({slug}::text = '' OR a.slug = {slug}::text)
         ORDER BY m.created_at DESC, m.id DESC"
    )
    .select_as()
    .await
}

pub async fn find(id: i64) -> laravel::Result<Option<MemoryResource>> {
    db::query!(
        "SELECT m.id, a.slug AS agent_slug, m.content, m.source_run_id, m.created_at
         FROM memories m JOIN agents a ON a.id = m.agent_id
         WHERE m.id = {id}"
    )
    .select_one_as()
    .await
}
