use laravel::prelude::*;

use crate::knowledge::documents::KnowledgeHit;
use crate::knowledge::{self, documents};

const DEFAULT_TOP_K: usize = 4;
const MAX_TOP_K: usize = 8;

/// `?q=&top_k=`: the same hybrid search the `search_knowledge` tool runs.
#[laravel::query]
pub struct SearchQuery {
    q: Option<String>,
    top_k: Option<usize>,
}

pub async fn index(Query(query): Query<SearchQuery>) -> laravel::Result<Json<Vec<KnowledgeHit>>> {
    let text = query.q.unwrap_or_default();
    if text.trim().chars().count() < 2 {
        return Ok(Json(Vec::new()));
    }

    let top_k = query.top_k.unwrap_or(DEFAULT_TOP_K).clamp(1, MAX_TOP_K);
    let hits = documents::search(knowledge::embedder().as_ref(), text.trim(), top_k).await?;

    Ok(Json(hits))
}
