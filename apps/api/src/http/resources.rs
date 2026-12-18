//! JSON shapes that mirror `packages/contracts/src/index.ts` when a model alone doesn't fit...

use laravel::pagination::Paginator;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::models::{Approval, ApprovalStatus, Run, RunMode, RunStatus, RunStep, RunTrigger};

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
    pub previous_run_id: Option<i64>,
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
            previous_run_id: run.previous_run_id,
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

/// `202 Accepted` with a JSON body: the work was queued, not done yet (ADR 0010).
pub struct Accepted<T>(pub T);

impl<T: Serialize> IntoResponse for Accepted<T> {
    fn into_response(self) -> Response {
        (StatusCode::ACCEPTED, Json(self.0)).into_response()
    }
}

/// An approval plus the agent that asked for it (`Approval` in the contract).
#[derive(Debug, Serialize)]
pub struct ApprovalResource {
    pub id: i64,
    pub run_id: i64,
    pub agent_slug: String,
    pub tool_call_id: String,
    pub tool_name: String,
    pub arguments: serde_json::Value,
    pub status: ApprovalStatus,
    pub reason: Option<String>,
    pub decided_at: Option<Timestamp>,
    pub created_at: Timestamp,
}

impl From<Approval> for ApprovalResource {
    fn from(approval: Approval) -> Self {
        let agent_slug = approval
            .run
            .try_loaded()
            .and_then(|run| run.agent.try_loaded())
            .map(|agent| agent.slug.clone())
            .unwrap_or_default();

        Self {
            id: approval.id,
            run_id: approval.run_id,
            agent_slug,
            tool_call_id: approval.tool_call_id,
            tool_name: approval.tool_name,
            // The human sees what the tool will do, with PII/secrets masked like the ledger...
            arguments: crate::harness::guardrails::redact_value(&approval.arguments),
            status: approval.status,
            reason: approval.reason,
            decided_at: approval.decided_at,
            created_at: approval.created_at,
        }
    }
}
