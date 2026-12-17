//! JSON shapes that mirror `packages/contracts/src/index.ts` when a model alone doesn't fit...

use laravel::pagination::Paginator;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::models::{Run, RunMode, RunStatus, RunStep, RunTrigger};

#[derive(Debug, Serialize)]
pub struct Paginated<T> {
    pub data: Vec<T>,
    pub meta: PageMeta,
}

#[derive(Debug, Serialize)]
pub struct PageMeta {
    pub page: u64,
    pub per_page: u64,
    pub total: u64,
}

impl<T> From<Paginator<T>> for Paginated<T> {
    fn from(paginator: Paginator<T>) -> Self {
        let meta = PageMeta {
            page: paginator.current_page(),
            per_page: paginator.per_page(),
            total: paginator.total(),
        };

        Self {
            data: paginator.into_items(),
            meta,
        }
    }
}

/// A Run plus its agent's slug, so the panel can link to the agent without another request...
#[derive(Debug, Serialize)]
pub struct RunResource {
    pub id: i64,
    pub agent_id: i64,
    pub agent_slug: String,
    pub parent_run_id: Option<i64>,
    pub trigger: RunTrigger,
    pub mode: RunMode,
    pub status: RunStatus,
    pub input: String,
    pub output: Option<String>,
    pub error: Option<String>,
    pub limit_hit: Option<String>,
    pub iterations: i32,
    pub tokens_in: i32,
    pub tokens_out: i32,
    pub cost_usd: f64,
    pub started_at: Option<Timestamp>,
    pub finished_at: Option<Timestamp>,
    pub created_at: Timestamp,
}

impl From<Run> for RunResource {
    fn from(run: Run) -> Self {
        let agent_slug = run
            .agent
            .try_loaded()
            .map(|agent| agent.slug.clone())
            .unwrap_or_default();

        Self {
            id: run.id,
            agent_id: run.agent_id,
            agent_slug,
            parent_run_id: run.parent_run_id,
            trigger: run.trigger,
            mode: run.mode,
            status: run.status,
            input: run.input,
            output: run.output,
            error: run.error,
            limit_hit: run.limit_hit,
            iterations: run.iterations,
            tokens_in: run.tokens_in,
            tokens_out: run.tokens_out,
            cost_usd: run.cost_usd.to_f64().unwrap_or_default(),
            started_at: run.started_at,
            finished_at: run.finished_at,
            created_at: run.created_at,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct RunWithSteps {
    #[serde(flatten)]
    pub run: RunResource,
    pub steps: Vec<RunStep>,
    pub children: Vec<RunResource>,
}
