use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::http::resources::{Accepted, Paginated, RunResource, RunWithSteps};
use crate::jobs::ExecuteRun;
use crate::models::{Agent, Run, RunMode, RunStatus, RunStep};

const PER_PAGE: u64 = 20;

/// Unknown or malformed filters are dropped instead of failing, like a shared bookmark would expect...
#[laravel::query]
pub struct RunFilters {
    agent: Option<String>,
    status: Option<RunStatus>,
}

/// `StartRunInput` in the contract. The input length guardrail (8k chars) runs in the harness,
/// so a long input is recorded as `blocked` instead of being refused here...
#[laravel::input]
#[validate(anyone)]
pub struct StartRun {
    #[validate(required, exists(Agent::slug))]
    pub agent_slug: String,
    #[validate(required, max_length(50000))]
    pub input: String,
    pub mode: Option<RunMode>,
    /// Continues the conversation of an earlier, finished run of the same agent (soft memory).
    #[validate(exists(Run::id))]
    pub previous_run_id: Option<i64>,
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

/// Records the run as `queued`, queues `ExecuteRun` and answers 202 at once (ADR 0010).
pub async fn store(Valid(input): Valid<StartRun>) -> laravel::Result<Accepted<RunResource>> {
    let agent = Agent::query()
        .filter(Agent::slug.eq(&input.agent_slug))
        .first_or_fail()
        .await?;

    if let Some(previous_id) = input.previous_run_id {
        check_previous(&agent, previous_id).await?;
    }

    let mut run = create!(Run {
        agent: &agent,
        mode: input.mode.unwrap_or(agent.mode),
        input: &input.input,
        previous_run_id: input.previous_run_id,
    })
    .await?;

    ExecuteRun { run_id: run.id }.dispatch().await?;

    run.load(Run::agent).await?;

    Ok(Accepted(run.into()))
}

/// A conversation continues only with the same agent and only after the earlier run finished
/// (its ledger is then final, so the rebuilt history never changes under the new run).
async fn check_previous(agent: &Agent, previous_id: i64) -> laravel::Result<()> {
    let previous = Run::find_or_fail(previous_id).await?;

    if previous.agent_id != agent.id {
        invalid!(previous_run_id => "O run anterior é de outro agente: só dá para continuar a conversa com o mesmo agente.");
    }

    if !previous.status.is_terminal() {
        invalid!(previous_run_id => "O run anterior ainda não terminou: espere ele acabar para continuar a conversa.");
    }

    Ok(())
}
