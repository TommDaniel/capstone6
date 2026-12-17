use laravel::db::Vector;
use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;

use crate::models::Agent;

/// A hard-memory fact an agent chose to keep (`remember_fact`)...
#[model]
pub struct Memory {
    pub id: i64,
    pub agent_id: i64,
    pub content: String,
    #[serde(skip)]
    pub embedding: Option<Vector>,
    pub source_run_id: Option<i64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    #[serde(skip)]
    pub agent: BelongsTo<Agent>,
}
