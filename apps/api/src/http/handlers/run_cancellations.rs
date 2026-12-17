use laravel::model::update;
use laravel::prelude::*;

use crate::harness::events::EventBus;
use crate::harness::steps::StepPayload;
use crate::http::resources::RunResource;
use crate::models::{Approval, ApprovalStatus, Run, RunStatus};

/// Cancels a run that has not finished. A running run stops at its next iteration (the loop
/// re-reads the status); pending approvals of the run are closed as denied.
pub async fn store(mut run: Run) -> laravel::Result<Json<RunResource>> {
    if !run.status.can_transition_to(RunStatus::Cancelled) {
        laravel::abort!(409, "Este run já terminou e não pode ser cancelado.");
    }

    let was_idle = run.status != RunStatus::Running;
    let now = laravel::now().timestamp();

    update!(run {
        status: RunStatus::Cancelled,
        error: Some("cancelado pelo usuário".to_owned()),
        finished_at: Some(now),
    })
    .await?;

    update!(Approval::query()
        .filter(Approval::run_id.eq(run.id))
        .filter(Approval::status.eq(ApprovalStatus::Pending)) {
        status: ApprovalStatus::Denied,
        reason: Some("run cancelado".to_owned()),
        decided_at: Some(now),
    })
    .await?;

    // Only an idle run gets a ledger step here: a running one belongs to the worker's writer...
    if was_idle {
        EventBus::standard()
            .step(run.id, StepPayload::error("cancelado pelo usuário", None))
            .await?;
    }

    run.load(Run::agent).await?;

    Ok(Json(run.into()))
}
