use laravel::model::model;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

/// Simulated ticketing system written by the sensitive `create_ticket` tool...
#[model]
pub struct Ticket {
    pub id: i64,
    pub title: String,
    pub body: String,
    #[default]
    pub priority: TicketPriority,
    pub created_by_run_id: Option<i64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum TicketPriority {
    Low,
    #[default]
    Medium,
    High,
    Urgent,
}
