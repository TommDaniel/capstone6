//! `EventBus` (Observer): the harness only *announces* what happened. Persisting the step in the
//! append-only ledger and logging it are independent subscribers. The SSE endpoint reads the ledger
//! (the worker and the API are different processes, ADR 0010), so the ledger is the source of truth.

use std::collections::HashMap;
use std::sync::Mutex;

use async_trait::async_trait;
use laravel::model::create;

use crate::harness::steps::StepPayload;
use crate::models::{RunStatus, RunStep};

pub enum HarnessEvent<'a> {
    Step {
        run_id: i64,
        payload: &'a StepPayload,
        duration_ms: Option<i32>,
    },
    Status {
        run_id: i64,
        from: RunStatus,
        to: RunStatus,
    },
}

#[async_trait]
pub trait RunObserver: Send + Sync {
    async fn notify(&self, event: &HarnessEvent<'_>) -> laravel::Result<()>;
}

pub struct EventBus {
    observers: Vec<Box<dyn RunObserver>>,
}

impl EventBus {
    pub fn new(observers: Vec<Box<dyn RunObserver>>) -> Self {
        Self { observers }
    }

    /// The ledger writer plus the structured log.
    pub fn standard() -> Self {
        Self::new(vec![Box::new(LedgerWriter::default()), Box::new(TracingLog)])
    }

    pub async fn step(&self, run_id: i64, payload: StepPayload) -> laravel::Result<()> {
        self.step_timed(run_id, payload, None).await
    }

    pub async fn step_timed(&self, run_id: i64, payload: StepPayload, duration_ms: Option<i32>) -> laravel::Result<()> {
        self.publish(&HarnessEvent::Step {
            run_id,
            payload: &payload,
            duration_ms,
        })
        .await
    }

    pub async fn publish(&self, event: &HarnessEvent<'_>) -> laravel::Result<()> {
        for observer in &self.observers {
            observer.notify(event).await?;
        }

        Ok(())
    }
}

/// Appends steps with a growing `seq` per run. The next number starts from the ledger itself, so
/// a run resumed by another job (after HITL) keeps counting where it stopped.
#[derive(Default)]
pub struct LedgerWriter {
    next_seq: Mutex<HashMap<i64, i32>>,
}

impl LedgerWriter {
    async fn take_seq(&self, run_id: i64) -> laravel::Result<i32> {
        if let Some(seq) = self.bump(run_id) {
            return Ok(seq);
        }

        let last: Option<i32> = RunStep::query()
            .filter(RunStep::run_id.eq(run_id))
            .max(RunStep::seq)
            .await?;

        if let Ok(mut map) = self.next_seq.lock() {
            map.entry(run_id).or_insert(last.unwrap_or(0));
        }

        self.bump(run_id)
            .ok_or_else(|| laravel::Error::msg("ledger sequence unavailable"))
    }

    fn bump(&self, run_id: i64) -> Option<i32> {
        let mut map = self.next_seq.lock().ok()?;
        let seq = map.get_mut(&run_id)?;
        *seq += 1;

        Some(*seq)
    }
}

#[async_trait]
impl RunObserver for LedgerWriter {
    async fn notify(&self, event: &HarnessEvent<'_>) -> laravel::Result<()> {
        let HarnessEvent::Step {
            run_id,
            payload,
            duration_ms,
        } = event
        else {
            return Ok(());
        };

        let seq = self.take_seq(*run_id).await?;

        create!(RunStep {
            run_id: *run_id,
            seq,
            kind: payload.kind(),
            payload: serde_json::to_value(payload)?,
            duration_ms: *duration_ms,
        })
        .await?;

        Ok(())
    }
}

pub struct TracingLog;

#[async_trait]
impl RunObserver for TracingLog {
    async fn notify(&self, event: &HarnessEvent<'_>) -> laravel::Result<()> {
        match event {
            HarnessEvent::Step { run_id, payload, .. } => {
                tracing::info!(run_id, kind = ?payload.kind(), summary = payload.summary(), "run step");
            }
            HarnessEvent::Status { run_id, from, to } => {
                tracing::info!(run_id, ?from, ?to, "run status");
            }
        }

        Ok(())
    }
}
