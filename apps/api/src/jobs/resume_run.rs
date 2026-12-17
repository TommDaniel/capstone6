use laravel::queue::{Queueable, job};

use crate::harness::Harness;
use crate::jobs::execute_run::mark_failed;

/// Continues a run after a human approved or denied its sensitive tool call (ADR 0010).
#[derive(Queueable)]
pub struct ResumeRun {
    pub run_id: i64,
    pub approval_id: i64,
}

#[job(name = "runs.resume", timeout = 10.minutes())]
impl ResumeRun {
    async fn handle(self) -> laravel::Result<()> {
        Harness::from_config().resume(self.run_id, self.approval_id).await?;

        Ok(())
    }

    async fn failed(self, error: &laravel::Error) -> laravel::Result<()> {
        mark_failed(self.run_id, error).await
    }
}
