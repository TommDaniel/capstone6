use app::models::{Approval, Run, RunStatus};
use laravel::testing::prelude::*;

async fn paused_ticket_run(app: &Application) -> laravel::Result<(Run, Approval)> {
    app.post("/api/runs")
        .json(json!({ "agent_slug": "operador", "input": "#ticket deploy lento" }))
        .await
        .assert_status(202);

    let run = Run::query().first_or_fail().await?;
    let approval = Approval::query()
        .filter(Approval::run_id.eq(run.id))
        .first_or_fail()
        .await?;

    Ok((run, approval))
}

#[laravel::test]
async fn pending_approvals_are_listed_with_the_agent_and_arguments(app: Application) -> laravel::Result<()> {
    let (run, approval) = paused_ticket_run(&app).await?;

    app.get("/api/approvals?status=pending")
        .await
        .assert_ok()
        .assert_json_count(1)
        .assert_json(json!([{
            "id": approval.id, "run_id": run.id, "agent_slug": "operador", "tool_name": "create_ticket",
            "status": "pending", "reason": null, "decided_at": null,
            "arguments": { "priority": "high", "title": "Deploy lento no ambiente de homologação" }
        }]))
        .assert_exact_json_structure(json!({ "*": ["id", "run_id", "agent_slug", "tool_call_id", "tool_name",
                                              "arguments", "status", "reason", "decided_at", "created_at"] }));

    app.get("/api/approvals?status=approved").await.assert_json_count(0);
    app.get("/api/approvals").await.assert_json_count(1);

    Ok(())
}

#[laravel::test]
async fn approving_resumes_the_run(app: Application) -> laravel::Result<()> {
    let (run, approval) = paused_ticket_run(&app).await?;

    app.post(format!("/api/approvals/{}/approve", approval.id))
        .await
        .assert_ok()
        .assert_json_path("status", "approved");

    assert_eq!(Run::find_or_fail(run.id).await?.status, RunStatus::Succeeded);

    Ok(())
}

#[laravel::test]
async fn an_approval_is_decided_only_once(app: Application) -> laravel::Result<()> {
    let (_, approval) = paused_ticket_run(&app).await?;

    app.post(format!("/api/approvals/{}/deny", approval.id))
        .json(json!({ "reason": "agora não" }))
        .await
        .assert_ok();

    app.post(format!("/api/approvals/{}/approve", approval.id))
        .json(json!({}))
        .await
        .assert_status(409);

    Ok(())
}

#[laravel::test]
async fn a_deny_reason_is_limited(app: Application) -> laravel::Result<()> {
    let (_, approval) = paused_ticket_run(&app).await?;

    app.post(format!("/api/approvals/{}/deny", approval.id))
        .json(json!({ "reason": "x".repeat(501) }))
        .await
        .assert_invalid(&["reason"]);

    Ok(())
}

#[laravel::test]
async fn an_unknown_approval_is_not_found(app: Application) {
    app.post("/api/approvals/999999999/approve")
        .json(json!({}))
        .await
        .assert_not_found();
}
