//! How a run moves between statuses (State pattern) and how it ends. Every move goes through
//! `transition`, which re-reads the status and asks `RunStatus::can_transition_to`: a run that a
//! human cancelled meanwhile is never overwritten by the worker.

use laravel::model::update;
use laravel::numeric::Decimal;

use super::Harness;
use super::events::HarnessEvent;
use super::limits::LimitHit;
use super::steps::StepPayload;
use crate::harness::llm::Usage;
use crate::models::{Run, RunStatus};

impl Harness {
    pub(crate) async fn transition(&self, run: &mut Run, to: RunStatus) -> laravel::Result<bool> {
        let Some(current) = run.fresh().await? else {
            return Ok(false);
        };

        if !current.status.can_transition_to(to) {
            run.status = current.status;
            return Ok(false);
        }

        let from = current.status;
        let now = laravel::now().timestamp();
        let started_at = run.started_at.or(Some(now));
        let finished_at = to.is_terminal().then_some(now);

        update!(run {
            status: to,
            started_at,
            finished_at,
        })
        .await?;

        self.bus
            .publish(&HarnessEvent::Status {
                run_id: run.id,
                from,
                to,
            })
            .await?;

        Ok(true)
    }

    pub(crate) async fn is_cancelled(&self, run: &Run) -> laravel::Result<bool> {
        Ok(run
            .fresh()
            .await?
            .is_none_or(|current| current.status == RunStatus::Cancelled))
    }

    pub(crate) async fn fail(&self, run: &mut Run, message: String) -> laravel::Result<()> {
        self.end_with_error(run, RunStatus::Failed, message, None).await
    }

    pub(crate) async fn block(&self, run: &mut Run, reason: String) -> laravel::Result<()> {
        self.end_with_error(
            run,
            RunStatus::Blocked,
            format!("bloqueado pelo guardrail: {reason}"),
            None,
        )
        .await
    }

    pub(crate) async fn stop_at_limit(&self, run: &mut Run, hit: LimitHit, message: String) -> laravel::Result<()> {
        self.end_with_error(run, RunStatus::LimitReached, message, Some(hit))
            .await
    }

    async fn end_with_error(
        &self,
        run: &mut Run,
        status: RunStatus,
        message: String,
        hit: Option<LimitHit>,
    ) -> laravel::Result<()> {
        let limit = hit.map(LimitHit::as_str);

        self.bus
            .step(run.id, StepPayload::error(message.clone(), limit))
            .await?;

        update!(run {
            error: Some(message),
            limit_hit: limit.map(str::to_owned),
        })
        .await?;

        self.transition(run, status).await?;

        Ok(())
    }

    /// Usage of every LLM call is added to the run as it happens, so the panel sees cost live.
    pub(crate) async fn add_usage(&self, run: &mut Run, usage: &Usage) -> laravel::Result<()> {
        self.charge(run, usage, 1).await
    }

    /// A side call (the JEV decision, the LLM router's question) costs money but is not a loop
    /// iteration, so it adds tokens and cost only.
    pub(crate) async fn add_side_usage(&self, run: &mut Run, usage: &Usage) -> laravel::Result<()> {
        self.charge(run, usage, 0).await
    }

    async fn charge(&self, run: &mut Run, usage: &Usage, iterations: i32) -> laravel::Result<()> {
        let cost: Decimal = format!("{:.8}", usage.cost_usd).parse().unwrap_or_default();
        let tokens_in = usage.tokens_in as i32;
        let tokens_out = usage.tokens_out as i32;

        update!(run {
            iterations += iterations,
            tokens_in += tokens_in,
            tokens_out += tokens_out,
            cost_usd += cost,
        })
        .await?;

        Ok(())
    }
}
