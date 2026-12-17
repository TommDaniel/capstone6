use laravel::http::sse::{Event, EventStream};
use laravel::prelude::*;
use laravel::task;
use serde_json::json;

use crate::http::resources::RunResource;
use crate::models::{Run, RunStatus, RunStep};

/// Live view of a run (ADR 0006/0010): first a replay of the ledger, then polling every ~300 ms
/// for new steps and status changes. Ends with `done` once the run reaches a final status.
pub async fn index(run: Run) -> EventStream {
    let run_id = run.id;

    EventStream::channel(async move |sender| {
        let mut last_seq = 0;
        let mut last_status: Option<RunStatus> = None;

        for _ in 0..MAX_POLLS {
            // Status first, steps second: when the status is final, every step is already written...
            let run = Run::find_or_fail(run_id).await?;

            for step in new_steps(run_id, last_seq).await? {
                last_seq = step.seq;
                sender
                    .send(Event::new("step", Json(json!({ "type": "step", "step": step }))))
                    .await?;
            }

            if last_status != Some(run.status) {
                last_status = Some(run.status);
                let status = json!({ "type": "status", "run_id": run_id, "status": run.status });
                sender.send(Event::new("status", Json(status))).await?;
            }

            if run.status.is_terminal() {
                return send_done(&sender, run).await;
            }

            task::sleep(300.milliseconds()).await;
        }

        Ok(())
    })
    .without_end_event()
}

/// About 30 minutes of polling, then the client reconnects (EventSource does it by itself).
const MAX_POLLS: u32 = 6_000;

async fn new_steps(run_id: i64, after_seq: i32) -> laravel::Result<Vec<RunStep>> {
    RunStep::query()
        .filter(RunStep::run_id.eq(run_id))
        .filter(RunStep::seq.gt(after_seq))
        .order_by(RunStep::seq)
        .get()
        .await
}

async fn send_done(sender: &laravel::http::sse::Sender, mut run: Run) -> laravel::Result<()> {
    run.load(Run::agent).await?;
    let done = json!({ "type": "done", "run": RunResource::from(run) });

    sender.send(Event::new("done", Json(done))).await?;

    Ok(())
}
