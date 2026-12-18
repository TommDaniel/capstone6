use laravel::http::{Created, NoContent};
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::knowledge;
use crate::knowledge::memories::{self, MemoryResource, Remembered};
use crate::models::{Agent, Memory};

#[laravel::query]
pub struct MemoryFilters {
    agent: Option<String>,
}

/// `MemoryInput` in the contract (manual entry from the panel).
#[laravel::input]
#[validate(anyone)]
pub struct NewMemory {
    #[validate(required, exists(Agent::slug))]
    pub agent_slug: String,
    #[validate(required, min_length(5), max_length(1000))]
    pub content: String,
}

pub async fn index(Query(filters): Query<MemoryFilters>) -> laravel::Result<Json<Vec<MemoryResource>>> {
    Ok(Json(memories::list(filters.agent.as_deref()).await?))
}

/// Same path as the `remember_fact` tool: PII and secrets are masked before storing, and a fact
/// the agent already knows is refused (422) instead of duplicated.
pub async fn store(Valid(input): Valid<NewMemory>) -> laravel::Result<Created<MemoryResource>> {
    let agent = Agent::query()
        .filter(Agent::slug.eq(&input.agent_slug))
        .first_or_fail()
        .await?;

    let id = match memories::remember(knowledge::embedder().as_ref(), agent.id, &input.content, None).await? {
        Remembered::Stored { id, .. } => id,
        Remembered::Duplicate { id, .. } => {
            invalid!(content => format!("O agente já tem um fato muito parecido na memória (#{id})."))
        }
    };

    Ok(Created(memories::find(id).await?.or_abort(404)?))
}

pub async fn destroy(memory: Memory) -> laravel::Result<NoContent> {
    memory.delete().await?;

    Ok(NoContent)
}
