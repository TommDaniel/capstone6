use laravel::prelude::*;

use crate::http::resources::{Paginated, RunResource, RunWithSteps};
use crate::models::{Agent, Run, RunStatus, RunStep};

const PER_PAGE: u64 = 20;

/// Unknown or malformed filters are dropped instead of failing, like a shared bookmark would expect...
#[laravel::query]
pub struct RunFilters {
    agent: Option<String>,
    status: Option<RunStatus>,
}

pub async fn index(Query(filters): Query<RunFilters>) -> laravel::Result<Json<Paginated<RunResource>>> {
    let mut runs = Run::query().with(Run::agent);

    if let Some(slug) = filters.agent {
        let agent_ids = Agent::query().filter(Agent::slug.eq(slug)).select_column(Agent::id);
        runs = runs.filter(Run::agent_id.is_in(agent_ids));
    }

    if let Some(status) = filters.status {
        runs = runs.filter(Run::status.eq(status));
    }

    let page = runs
        .order_by(Run::created_at.desc())
        .order_by(Run::id.desc())
        .paginate(PER_PAGE)
        .await?
        .map(RunResource::from);

    Ok(Json(page.into()))
}

pub async fn show(mut run: Run) -> laravel::Result<Json<RunWithSteps>> {
    run.load(Run::agent).await?;

    let steps = run.steps().order_by(RunStep::seq).get().await?;

    let children = run.children().with(Run::agent).order_by(Run::id).get().await?;

    Ok(Json(RunWithSteps {
        run: run.into(),
        steps,
        children: children.into_iter().map(RunResource::from).collect(),
    }))
}
