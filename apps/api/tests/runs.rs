use app::models::{Agent, Run, RunMode, RunStatus, RunStep, RunTrigger, StepKind};
use laravel::model::create;
use laravel::testing::prelude::*;

async fn agent(slug: &str) -> laravel::Result<Agent> {
    Agent::query().filter(Agent::slug.eq(slug)).first_or_fail().await
}

async fn run_for(agent: &Agent, status: RunStatus) -> laravel::Result<Run> {
    create!(Run {
        agent,
        mode: RunMode::Loop,
        status,
        input: "Qual é a política de deploy?",
    })
    .await
}

#[laravel::test]
async fn runs_are_listed_newest_first_with_page_meta(app: Application) -> laravel::Result<()> {
    let maestro = agent("maestro").await?;
    let first = run_for(&maestro, RunStatus::Succeeded).await?;
    let second = run_for(&maestro, RunStatus::Running).await?;

    app.get("/api/runs")
        .await
        .assert_ok()
        .assert_json(json!({
            "data": [
                { "id": second.id, "agent_slug": "maestro", "status": "running" },
                { "id": first.id, "agent_slug": "maestro", "status": "succeeded",
                  "trigger": "manual", "mode": "loop", "cost_usd": 0.0, "iterations": 0 },
            ],
            "meta": { "page": 1, "per_page": 20, "total": 2 },
        }))
        .assert_json_missing_path("data.0.updated_at");

    Ok(())
}

#[laravel::test]
async fn runs_can_be_filtered_by_agent_and_status(app: Application) -> laravel::Result<()> {
    let maestro = agent("maestro").await?;
    let operador = agent("operador").await?;
    run_for(&maestro, RunStatus::Succeeded).await?;
    let wanted = run_for(&operador, RunStatus::AwaitingApproval).await?;
    run_for(&operador, RunStatus::Failed).await?;

    app.get("/api/runs?agent=operador&status=awaiting_approval")
        .await
        .assert_ok()
        .assert_json_count_at("data", 1)
        .assert_json_path("data.0.id", wanted.id)
        .assert_json_path("meta.total", 1);

    app.get("/api/runs?agent=operador")
        .await
        .assert_json_path("meta.total", 2);

    Ok(())
}

#[laravel::test]
async fn an_unknown_status_filter_is_ignored(app: Application) -> laravel::Result<()> {
    run_for(&agent("maestro").await?, RunStatus::Queued).await?;

    app.get("/api/runs?status=exploded")
        .await
        .assert_ok()
        .assert_json_path("meta.total", 1);

    Ok(())
}

#[laravel::test]
async fn runs_are_paginated(app: Application) -> laravel::Result<()> {
    let maestro = agent("maestro").await?;
    for _ in 0..21 {
        run_for(&maestro, RunStatus::Succeeded).await?;
    }

    app.get("/api/runs?page=2")
        .await
        .assert_ok()
        .assert_json_count_at("data", 1)
        .assert_json(json!({ "meta": { "page": 2, "per_page": 20, "total": 21 } }));

    Ok(())
}

#[laravel::test]
async fn a_run_is_shown_with_ordered_steps_and_children(app: Application) -> laravel::Result<()> {
    let maestro = agent("maestro").await?;
    let parent = run_for(&maestro, RunStatus::Succeeded).await?;

    create!(RunStep {
        run: &parent,
        seq: 2,
        kind: StepKind::LlmCall,
        payload: json!({ "model": "x" })
    })
    .await?;
    create!(RunStep {
        run: &parent,
        seq: 1,
        kind: StepKind::Input,
        payload: json!({ "text": "oi" })
    })
    .await?;

    let child = create!(Run {
        agent: &agent("pesquisador").await?,
        parent_run_id: parent.id,
        trigger: RunTrigger::Handoff,
        mode: RunMode::Loop,
        input: "Busque a política",
    })
    .await?;

    app.get(format!("/api/runs/{}", parent.id))
        .await
        .assert_ok()
        .assert_json(json!({
            "id": parent.id,
            "agent_slug": "maestro",
            "steps": [
                { "seq": 1, "kind": "input", "payload": { "text": "oi" }, "run_id": parent.id },
                { "seq": 2, "kind": "llm_call", "duration_ms": null },
            ],
            "children": [
                { "id": child.id, "agent_slug": "pesquisador", "trigger": "handoff",
                  "parent_run_id": parent.id },
            ],
        }));

    Ok(())
}

#[laravel::test]
async fn an_unknown_run_is_not_found(app: Application) {
    app.get("/api/runs/999999999").await.assert_not_found();
}
