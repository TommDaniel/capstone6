use laravel::model::update;
use laravel::queue::{Queueable, job};

use crate::harness::Harness;
use crate::models::{Run, RunStatus};

/// Runs a queued run in the worker (ADR 0010). `POST /api/runs` answers 202 right after queueing it.
#[derive(Queueable)]
pub struct ExecuteRun {
    pub run_id: i64,
}

#[job(name = "runs.execute", timeout = 10.minutes())]
impl ExecuteRun {
    async fn handle(self) -> laravel::Result<()> {
        Harness::from_config().execute(self.run_id).await?;

        Ok(())
    }

    async fn failed(self, error: &laravel::Error) -> laravel::Result<()> {
        mark_failed(self.run_id, error).await
    }
}

/// An unexpected error (database down, worker timeout) must not leave the run "running" forever.
pub(crate) async fn mark_failed(run_id: i64, error: &laravel::Error) -> laravel::Result<()> {
    let Some(mut run) = Run::find(run_id).await? else {
        return Ok(());
    };

    if run.status.is_terminal() {
        return Ok(());
    }

    update!(run {
        status: RunStatus::Failed,
        error: Some(format!("erro interno do worker: {error}")),
        finished_at: Some(laravel::now().timestamp()),
    })
    .await?;

    Ok(())
}
