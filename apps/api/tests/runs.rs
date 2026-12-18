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

#[laravel::test]
async fn starting_a_run_answers_202_and_queues_it(app: Application) -> laravel::Result<()> {
    let queue = laravel::queue::fake();

    app.post("/api/runs")
        .json(json!({ "agent_slug": "operador", "input": "#calc 2+2" }))
        .await
        .assert_status(202)
        .assert_json(
            json!({ "agent_slug": "operador", "status": "queued", "mode": "loop", "trigger": "manual",
                             "input": "#calc 2+2", "output": null }),
        );

    let run = Run::query().first_or_fail().await?;
    queue.assert_pushed_where::<app::jobs::ExecuteRun>(|job| job.run_id == run.id);

    Ok(())
}

#[laravel::test]
async fn a_started_run_is_executed_by_the_job(app: Application) -> laravel::Result<()> {
    app.post("/api/runs")
        .json(json!({ "agent_slug": "operador", "input": "#calc quanto é (12*7)+3?", "mode": "single_shot" }))
        .await
        .assert_status(202);

    let run = Run::query().first_or_fail().await?;

    app.get(format!("/api/runs/{}", run.id))
        .await
        .assert_ok()
        .assert_json(json!({ "status": "succeeded", "mode": "single_shot", "iterations": 2,
                             "output": "O resultado de (12*7)+3 é 87 (conferido com a calculadora)." }))
        .assert_json_path("steps.0.kind", "input")
        .assert_json_path("steps.0.payload.summary", "Pedido recebido: #calc quanto é (12*7)+3?");

    Ok(())
}

#[laravel::test]
async fn starting_a_run_validates_the_input(app: Application) {
    app.post("/api/runs")
        .json(json!({ "agent_slug": "fantasma", "input": "", "mode": "turbo" }))
        .await
        .assert_invalid(&["agent_slug", "input", "mode"]);
}

#[laravel::test]
async fn the_event_stream_replays_the_ledger_and_ends_with_done(app: Application) -> laravel::Result<()> {
    app.post("/api/runs")
        .json(json!({ "agent_slug": "operador", "input": "#calc 1+1" }))
        .await
        .assert_status(202);
    let run = Run::query().first_or_fail().await?;

    let response = app.get(format!("/api/runs/{}/events", run.id)).await;

    response
        .assert_ok()
        .assert_header("content-type", "text/event-stream")
        .assert_see("event: step")
        .assert_see("\"kind\":\"tool_result\"")
        .assert_see("event: status")
        .assert_see("\"status\":\"succeeded\"")
        .assert_see("event: done");

    let body = response.text();
    assert!(
        body.find("event: done").unwrap() > body.rfind("event: step").unwrap(),
        "done came before a step"
    );
    assert_eq!(body.matches("event: done").count(), 1);

    Ok(())
}

#[laravel::test]
async fn a_queued_run_can_be_cancelled_once(app: Application) -> laravel::Result<()> {
    let run = run_for(&agent("operador").await?, RunStatus::Queued).await?;

    app.post(format!("/api/runs/{}/cancel", run.id))
        .await
        .assert_ok()
        .assert_json(
            json!({ "id": run.id, "status": "cancelled", "error": "cancelado pelo usuário", "agent_slug": "operador" }),
        );

    app.post(format!("/api/runs/{}/cancel", run.id))
        .await
        .assert_status(409);

    let steps = RunStep::query().filter(RunStep::run_id.eq(run.id)).get().await?;
    assert_eq!(steps.len(), 1);
    assert_eq!(steps[0].kind, StepKind::Error);

    Ok(())
}

#[laravel::test]
async fn cancelling_a_paused_run_closes_its_approval(app: Application) -> laravel::Result<()> {
    app.post("/api/runs")
        .json(json!({ "agent_slug": "operador", "input": "#ticket deploy lento" }))
        .await
        .assert_status(202);
    let run = Run::query().first_or_fail().await?;
    assert_eq!(run.status, RunStatus::AwaitingApproval);

    app.post(format!("/api/runs/{}/cancel", run.id)).await.assert_ok();

    app.get("/api/approvals?status=pending")
        .await
        .assert_ok()
        .assert_json_count(0);
    app.get("/api/approvals?status=denied")
        .await
        .assert_json_path("0.reason", "run cancelado");

    Ok(())
}

#[laravel::test]
async fn a_run_can_continue_a_finished_run_of_the_same_agent(app: Application) -> laravel::Result<()> {
    app.post("/api/runs")
        .json(json!({ "agent_slug": "pesquisador", "input": "qual o prazo de reembolso?" }))
        .await
        .assert_status(202);
    let previous = Run::query().first_or_fail().await?;

    app.post("/api/runs")
        .json(json!({ "agent_slug": "pesquisador", "input": "#continuar", "previous_run_id": previous.id }))
        .await
        .assert_status(202)
        .assert_json(json!({ "previous_run_id": previous.id, "parent_run_id": null }));

    let run = Run::query()
        .filter(Run::previous_run_id.eq(previous.id))
        .first_or_fail()
        .await?;
    app.get(format!("/api/runs/{}", run.id))
        .await
        .assert_json_path("previous_run_id", previous.id)
        .assert_json_path("steps.2.kind", "memory")
        .assert_json_path("steps.2.payload.operation", "soft_window")
        .assert_json_path_where("output", |output: String| output.contains("qual o prazo de reembolso?"));
    app.get(format!("/api/runs/{}", previous.id))
        .await
        .assert_json_path("previous_run_id", serde_json::Value::Null);

    Ok(())
}

#[laravel::test]
async fn a_conversation_only_continues_with_the_same_agent_after_it_finished(app: Application) -> laravel::Result<()> {
    let maestro = agent("maestro").await?;
    let pesquisador = agent("pesquisador").await?;
    let other_agent = run_for(&maestro, RunStatus::Succeeded).await?;
    let still_running = run_for(&pesquisador, RunStatus::Running).await?;

    for previous_run_id in [json!(other_agent.id), json!(still_running.id), json!(999_999_999)] {
        app.post("/api/runs")
            .json(json!({ "agent_slug": "pesquisador", "input": "oi", "previous_run_id": previous_run_id }))
            .await
            .assert_unprocessable()
            .assert_invalid(&["previous_run_id"]);
    }

    assert_eq!(Run::query().count().await?, 2);

    Ok(())
}
