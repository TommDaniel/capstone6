use laravel::db::{self, Json};
use laravel::model::{HasMany, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::Run;

/// Hard ceiling for `max_iterations`, whatever an agent's config says...
pub const MAX_ITERATIONS_CEILING: u32 = 12;

/// Tool names an agent may list. The phase 2 `ToolRegistry` becomes the source of truth...
pub const KNOWN_TOOLS: [&str; 8] = [
    "delegate_to_agent",
    "recall_memory",
    "search_knowledge",
    "fetch_url",
    "remember_fact",
    "calculator",
    "github_search_issues",
    "create_ticket",
];

#[model(route_key = "slug")]
pub struct Agent {
    pub id: i64,
    pub slug: String,
    pub name: String,
    pub role: AgentRole,
    #[default]
    pub description: String,
    pub instructions: String,
    pub model: String,
    pub effort: Effort,
    #[default]
    pub provider_prefs: ProviderPrefs,
    pub mode: RunMode,
    pub max_iterations: i32,
    #[default]
    pub tools: Json<Vec<String>>,
    #[default]
    pub is_seed: bool,
    #[default]
    pub is_delegable: bool,
    pub chain_to: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[has_many]
    #[serde(skip)]
    pub runs: HasMany<Run>,
}

impl Agent {
    pub fn is_dynamic(&self) -> bool {
        !self.is_seed
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum AgentRole {
    Orchestrator,
    Researcher,
    Operator,
    Reviewer,
    Custom,
}

/// Reasoning effort sent to OpenRouter as `reasoning.effort` (only when the model accepts it)...
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum Effort {
    None,
    Minimal,
    Low,
    Medium,
    High,
    Xhigh,
    Max,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum RunMode {
    SingleShot,
    Loop,
}

/// OpenRouter's `provider` object, stored per agent and editable in the panel...
#[laravel::input]
#[derive(Clone, Debug, Default, PartialEq, Serialize, db::Json)]
pub struct ProviderPrefs {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(max_items(20), each(max_length(100)))]
    pub order: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(max_items(20), each(max_length(100)))]
    pub only: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[validate(max_items(20), each(max_length(100)))]
    pub ignore: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sort: Option<ProviderSort>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub allow_fallbacks: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub data_collection: Option<DataCollection>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ProviderSort {
    Price,
    Throughput,
    Latency,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum DataCollection {
    Allow,
    Deny,
}
