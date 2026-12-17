use laravel::model::update;
use laravel::prelude::*;

use crate::http::resources::ApprovalResource;
use crate::jobs::ResumeRun;
use crate::models::{Approval, ApprovalStatus, Run, RunStatus};

#[laravel::input]
#[validate(anyone)]
pub struct Decision {
    #[validate(max_length(500))]
    pub reason: Option<String>,
}

/// The human said yes: the worker resumes the run and executes the tool with these exact arguments.
pub async fn approve(approval: Approval, Valid(input): Valid<Decision>) -> laravel::Result<Json<ApprovalResource>> {
    decide(approval, ApprovalStatus::Approved, input.reason).await
}

/// The human said no: the model receives "negado pelo humano: <motivo>" and adapts.
pub async fn deny(approval: Approval, Valid(input): Valid<Decision>) -> laravel::Result<Json<ApprovalResource>> {
    decide(approval, ApprovalStatus::Denied, input.reason).await
}

async fn decide(
    mut approval: Approval,
    status: ApprovalStatus,
    reason: Option<String>,
) -> laravel::Result<Json<ApprovalResource>> {
    if approval.status != ApprovalStatus::Pending {
        laravel::abort!(409, "Esta aprovação já foi decidida.");
    }

    let run = Run::find_or_fail(approval.run_id).await?;
    if run.status != RunStatus::AwaitingApproval {
        laravel::abort!(409, "O run não está aguardando aprovação.");
    }

    let reason = reason
        .map(|text| text.trim().to_owned())
        .filter(|text| !text.is_empty());
    update!(approval {
        status,
        reason,
        decided_at: Some(laravel::now().timestamp()),
    })
    .await?;

    ResumeRun {
        run_id: run.id,
        approval_id: approval.id,
    }
    .dispatch()
    .await?;

    approval.load(Approval::run.with(Run::agent)).await?;

    Ok(Json(approval.into()))
}
