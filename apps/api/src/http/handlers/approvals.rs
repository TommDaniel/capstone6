use laravel::prelude::*;

use crate::http::resources::ApprovalResource;
use crate::models::{Approval, ApprovalStatus, Run};

#[laravel::query]
pub struct ApprovalFilters {
    status: Option<ApprovalStatus>,
}

/// Newest first; `?status=pending` is what the panel's inbox asks for.
pub async fn index(Query(filters): Query<ApprovalFilters>) -> laravel::Result<Json<Vec<ApprovalResource>>> {
    let mut approvals = Approval::query().with(Approval::run.with(Run::agent));

    if let Some(status) = filters.status {
        approvals = approvals.filter(Approval::status.eq(status));
    }

    let approvals = approvals
        .order_by(Approval::created_at.desc())
        .order_by(Approval::id.desc())
        .get()
        .await?;

    Ok(Json(approvals.into_iter().map(ApprovalResource::from).collect()))
}
