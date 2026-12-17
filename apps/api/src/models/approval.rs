use laravel::model::{BelongsTo, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::Run;

/// A human decision (HITL) on a sensitive tool call the harness paused on...
#[model]
pub struct Approval {
    pub id: i64,
    pub run_id: i64,
    pub tool_call_id: String,
    pub tool_name: String,
    #[default]
    pub arguments: serde_json::Value,
    #[default]
    pub status: ApprovalStatus,
    pub reason: Option<String>,
    pub decided_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    #[serde(skip)]
    pub run: BelongsTo<Run>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ApprovalStatus {
    #[default]
    Pending,
    Approved,
    Denied,
}
