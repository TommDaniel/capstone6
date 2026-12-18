use laravel::http::{Created, NoContent};
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::harness::guardrails::GuardrailChain;
use crate::knowledge::documents::KnowledgeDocument;
use crate::knowledge::{self, documents};
use crate::models::Document;

/// `IngestDocumentInput` in the contract.
#[laravel::input]
#[validate(anyone)]
pub struct IngestDocument {
    #[validate(required, max_length(255))]
    pub title: String,
    #[validate(max_length(500))]
    pub source: Option<String>,
    #[validate(required, max_length(200000))]
    pub content: String,
}

pub async fn index() -> laravel::Result<Json<Vec<KnowledgeDocument>>> {
    Ok(Json(documents::list().await?))
}

/// A document is external content that will reach the model's context, so it goes through the
/// document guardrails first; one that tries to override the agents' instructions (or carries a
/// secret) is refused with 422 instead of poisoning the knowledge base (ADR 0012).
pub async fn store(Valid(input): Valid<IngestDocument>) -> laravel::Result<Created<KnowledgeDocument>> {
    let outcome = GuardrailChain::document().run(&input.content);
    if let Some(reason) = outcome.blocked {
        invalid!(content => format!("Documento recusado pelos guardrails: {reason}."));
    }

    let title = input.title.trim();
    let source = input
        .source
        .as_deref()
        .map(str::trim)
        .filter(|source| !source.is_empty())
        .unwrap_or(title);

    let id = documents::ingest(knowledge::embedder().as_ref(), title, source, &input.content).await?;
    let document = documents::find(id).await?.or_abort(404)?;

    Ok(Created(document))
}

pub async fn destroy(document: Document) -> laravel::Result<NoContent> {
    document.delete().await?;

    Ok(NoContent)
}
