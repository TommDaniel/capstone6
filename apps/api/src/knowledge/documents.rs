//! The knowledge base (RAG): ingestion (chunk → embed → pgvector) and the hybrid search used by
//! both `GET /api/knowledge/search` and the `search_knowledge` tool, so the panel shows exactly what
//! the agent sees.

use laravel::db::{self, Vector};
use laravel::model::create;
use laravel::time::Timestamp;
use serde::Serialize;

use super::chunker;
use super::embedder::{Embedder, embed_one};
use super::text::keyword_coverage;
use crate::models::{Chunk, Document};

/// Weight of the keyword half of the hybrid score: cosine (0..1) + up to this bonus, capped at 1.
pub const KEYWORD_BONUS: f64 = 0.2;
/// Hits below this hybrid score are noise for the agent and are dropped (with the real model an
/// unrelated chunk scores ~0.05, a relevant one 0.5+).
pub const MIN_SCORE: f64 = 0.3;
/// How many nearest chunks (by cosine) the keyword re-ranking looks at, per requested hit.
const CANDIDATES_PER_HIT: i64 = 4;
/// Characters of a chunk shown as the excerpt.
const EXCERPT_CHARS: usize = 600;

/// `KnowledgeDocument` in the contract.
#[derive(Debug, Serialize, db::FromRow)]
pub struct KnowledgeDocument {
    pub id: i64,
    pub title: String,
    pub source: String,
    pub chars: i64,
    pub chunks_count: i64,
    pub created_at: Timestamp,
}

/// `KnowledgeHit` in the contract.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct KnowledgeHit {
    pub document_id: i64,
    pub document: String,
    pub source: String,
    pub chunk_id: i64,
    pub score: f64,
    pub excerpt: String,
}

#[derive(db::FromRow)]
struct Candidate {
    chunk_id: i64,
    document_id: i64,
    document: String,
    source: String,
    content: String,
    similarity: f64,
}

/// Splits, embeds and stores a document with its chunks in one transaction (all or nothing).
pub async fn ingest(embedder: &dyn Embedder, title: &str, source: &str, content: &str) -> laravel::Result<i64> {
    let pieces = chunker::chunk(content);
    let vectors = embedder.embed(pieces.clone()).await?;

    db::transaction(async |_tx| {
        let document = create!(Document { title, source, content }).await?;

        for (seq, (piece, vector)) in pieces.iter().zip(&vectors).enumerate() {
            create!(Chunk {
                document_id: document.id,
                seq: seq as i32,
                content: piece,
                embedding: Vector::from(vector.clone()),
            })
            .await?;
        }

        Ok(document.id)
    })
    .await
}

pub async fn list() -> laravel::Result<Vec<KnowledgeDocument>> {
    db::query!(
        "SELECT d.id, d.title, d.source, char_length(d.content)::bigint AS chars,
                (SELECT count(*) FROM chunks c WHERE c.document_id = d.id) AS chunks_count, d.created_at
         FROM documents d ORDER BY d.created_at DESC, d.id DESC"
    )
    .select_as()
    .await
}

pub async fn find(id: i64) -> laravel::Result<Option<KnowledgeDocument>> {
    db::query!(
        "SELECT d.id, d.title, d.source, char_length(d.content)::bigint AS chars,
                (SELECT count(*) FROM chunks c WHERE c.document_id = d.id) AS chunks_count, d.created_at
         FROM documents d WHERE d.id = {id}"
    )
    .select_one_as()
    .await
}

/// Hybrid search: the nearest chunks by cosine (pgvector, HNSW index) are re-ranked with a
/// keyword bonus, so an exact term the embedding blurred (a code, a product name) still wins.
pub async fn search(embedder: &dyn Embedder, query: &str, top_k: usize) -> laravel::Result<Vec<KnowledgeHit>> {
    let vector = Vector::from(embed_one(embedder, query).await?);
    let candidates = top_k as i64 * CANDIDATES_PER_HIT;

    let rows: Vec<Candidate> = db::query!(
        "SELECT c.id AS chunk_id, c.document_id, d.title AS document, d.source, c.content,
                (1 - (c.embedding <=> {vector}))::float8 AS similarity
         FROM chunks c JOIN documents d ON d.id = c.document_id
         ORDER BY c.embedding <=> {vector}
         LIMIT {candidates}"
    )
    .select_as()
    .await?;

    Ok(rank(query, rows, top_k))
}

fn rank(query: &str, rows: Vec<Candidate>, top_k: usize) -> Vec<KnowledgeHit> {
    let mut hits: Vec<KnowledgeHit> = rows
        .into_iter()
        .map(|row| {
            let score = hybrid_score(row.similarity, keyword_coverage(query, &row.content));
            KnowledgeHit {
                document_id: row.document_id,
                document: row.document,
                source: row.source,
                chunk_id: row.chunk_id,
                score,
                excerpt: excerpt(&row.content),
            }
        })
        .filter(|hit| hit.score >= MIN_SCORE)
        .collect();

    hits.sort_by(|a, b| b.score.total_cmp(&a.score).then(a.chunk_id.cmp(&b.chunk_id)));
    hits.truncate(top_k);
    hits
}

/// Cosine clipped to 0..1 plus the keyword bonus, capped at 1 and rounded for stable output.
pub fn hybrid_score(similarity: f64, coverage: f64) -> f64 {
    let score = (similarity.max(0.0) + KEYWORD_BONUS * coverage).min(1.0);

    (score * 1000.0).round() / 1000.0
}

fn excerpt(content: &str) -> String {
    if content.chars().count() <= EXCERPT_CHARS {
        return content.to_owned();
    }

    let cut: String = content.chars().take(EXCERPT_CHARS).collect();

    format!("{}…", cut.trim_end())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn candidate(chunk_id: i64, content: &str, similarity: f64) -> Candidate {
        Candidate {
            chunk_id,
            document_id: 1,
            document: "Política".into(),
            source: "politica.md".into(),
            content: content.into(),
            similarity,
        }
    }

    #[test]
    fn the_hybrid_score_adds_a_capped_keyword_bonus() {
        assert_eq!(hybrid_score(0.5, 1.0), 0.7);
        assert_eq!(hybrid_score(0.95, 1.0), 1.0);
        assert_eq!(hybrid_score(-0.3, 0.0), 0.0);
    }

    #[test]
    fn keywords_reorder_close_candidates_and_noise_is_dropped() {
        let rows = vec![
            candidate(1, "texto genérico sobre processos", 0.42),
            candidate(2, "o prazo de reembolso é de 30 dias", 0.40),
            candidate(3, "nada a ver", 0.05),
        ];

        let hits = rank("prazo de reembolso", rows, 5);

        let ids: Vec<i64> = hits.iter().map(|hit| hit.chunk_id).collect();
        assert_eq!(ids, vec![2, 1]);
        assert_eq!(hits[0].score, 0.6);
    }

    #[test]
    fn long_chunks_are_cut_into_excerpts() {
        let text = "x".repeat(EXCERPT_CHARS + 50);

        assert!(excerpt(&text).ends_with('…'));
        assert_eq!(excerpt("curto"), "curto");
    }
}
