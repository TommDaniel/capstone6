use app::models::{Agent, Run, RunMode, RunStep, StepKind};
use laravel::model::{create, update};
use laravel::testing::prelude::*;

async fn step() -> laravel::Result<RunStep> {
    let maestro = Agent::query().filter(Agent::slug.eq("maestro")).first_or_fail().await?;
    let run = create!(Run {
        agent: &maestro,
        mode: RunMode::Loop,
        input: "oi"
    })
    .await?;

    create!(RunStep {
        run: &run,
        seq: 1,
        kind: StepKind::Input
    })
    .await
}

#[laravel::test]
async fn ledger_steps_cannot_be_rewritten(_app: Application) -> laravel::Result<()> {
    let mut step = step().await?;

    let rewrite = update!(step { kind: StepKind::Output }).await;

    assert!(rewrite.is_err(), "the database accepted an UPDATE on run_steps");

    Ok(())
}

#[laravel::test]
async fn ledger_steps_cannot_be_deleted(_app: Application) -> laravel::Result<()> {
    let step = step().await?;

    assert!(
        step.delete().await.is_err(),
        "the database accepted a DELETE on run_steps"
    );

    Ok(())
}

#[laravel::test]
async fn a_step_sequence_number_is_unique_per_run(_app: Application) -> laravel::Result<()> {
    let first = step().await?;

    let duplicate = create!(RunStep {
        run_id: first.run_id,
        seq: 1,
        kind: StepKind::Output
    })
    .await;

    assert!(duplicate.is_err());

    Ok(())
}
