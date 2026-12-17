use laravel::model::{BelongsTo, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::Run;

/// One entry of the append-only ledger. Never update or delete a step: record a new one...
#[model]
pub struct RunStep {
    pub id: i64,
    pub run_id: i64,
    pub seq: i32,
    pub kind: StepKind,
    #[default]
    pub payload: serde_json::Value,
    pub duration_ms: Option<i32>,
    #[default]
    pub created_at: Timestamp,

    #[belongs_to]
    #[serde(skip)]
    pub run: BelongsTo<Run>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum StepKind {
    Input,
    Guardrail,
    Retrieval,
    Memory,
    LlmCall,
    ToolCall,
    ToolResult,
    Routing,
    Approval,
    Handoff,
    Output,
    Error,
}
