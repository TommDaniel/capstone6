use app::models::{Agent, Run, RunMode};
use laravel::model::create;
use laravel::testing::prelude::*;

fn new_agent() -> serde_json::Value {
    json!({
        "name": "Analista de Custos",
        "role": "custom",
        "description": "Estima custos de infraestrutura.",
        "instructions": "Você calcula custos de nuvem com a calculadora.",
        "model": "openai/gpt-6-luna",
        "effort": "low",
        "provider_prefs": { "sort": "price", "data_collection": "deny" },
        "mode": "loop",
        "max_iterations": 4,
        "tools": ["calculator"],
        "is_delegable": true,
        "chain_to": null
    })
}

async fn maestro() -> laravel::Result<Agent> {
    Agent::query().filter(Agent::slug.eq("maestro")).first_or_fail().await
}

#[laravel::test]
async fn the_four_seed_agents_are_listed(app: Application) {
    app.get("/api/agents")
        .await
        .assert_ok()
        .assert_json_count(4)
        .assert_json(json!([
            { "slug": "maestro", "role": "orchestrator", "mode": "loop", "max_iterations": 6,
              "tools": ["delegate_to_agent", "recall_memory"], "is_seed": true,
              "is_delegable": false, "chain_to": "revisor", "effort": "medium",
              "model": "deepseek/deepseek-v4.1-flash", "provider_prefs": {} },
            { "slug": "pesquisador", "role": "researcher", "is_delegable": true,
              "tools": ["search_knowledge", "fetch_url", "remember_fact", "recall_memory"] },
            { "slug": "operador", "role": "operator", "is_delegable": true,
              "tools": ["calculator", "github_search_issues", "create_ticket"] },
            { "slug": "revisor", "role": "reviewer", "mode": "single_shot", "tools": [] },
        ]));
}

#[laravel::test]
async fn an_agent_is_shown_by_slug(app: Application) {
    app.get("/api/agents/operador")
        .await
        .assert_ok()
        .assert_json_path("slug", "operador")
        .assert_json_path("model", "openai/gpt-6-luna")
        .assert_json_structure(json!([
            "id",
            "slug",
            "name",
            "role",
            "description",
            "instructions",
            "model",
            "effort",
            "provider_prefs",
            "mode",
            "max_iterations",
            "tools",
            "is_seed",
            "is_delegable",
            "chain_to",
            "created_at",
            "updated_at"
        ]))
        .assert_json_missing_path("runs");
}

#[laravel::test]
async fn an_unknown_agent_is_not_found(app: Application) {
    app.get("/api/agents/fantasma").await.assert_not_found();
}

#[laravel::test]
async fn a_dynamic_agent_can_be_created(app: Application) -> laravel::Result<()> {
    app.post("/api/agents")
        .json(new_agent())
        .await
        .assert_created()
        .assert_json(json!({
            "slug": "analista-de-custos",
            "is_seed": false,
            "is_delegable": true,
            "tools": ["calculator"],
            "provider_prefs": { "sort": "price", "data_collection": "deny" },
        }));

    let agent = Agent::query()
        .filter(Agent::slug.eq("analista-de-custos"))
        .first_or_fail()
        .await?;
    assert!(agent.is_dynamic());
    assert_eq!(agent.max_iterations, 4);

    Ok(())
}

#[laravel::test]
async fn creating_an_agent_validates_its_input(app: Application) {
    app.post("/api/agents")
        .json(json!({
            "name": "",
            "role": "chef",
            "instructions": "",
            "model": "x",
            "effort": "turbo",
            "mode": "loop",
            "max_iterations": 13,
            "tools": ["calculator", "rm_rf"],
            "chain_to": "nao-existe"
        }))
        .await
        .assert_unprocessable()
        .assert_json_structure(json!(["message", "errors"]))
        .assert_invalid(&[
            "name",
            "role",
            "instructions",
            "effort",
            "max_iterations",
            "tools.1",
            "chain_to",
        ])
        .assert_valid(&["model", "mode"]);
}

#[laravel::test]
async fn max_iterations_must_be_at_least_one(app: Application) {
    let mut input = new_agent();
    input["max_iterations"] = json!(0);

    app.post("/api/agents")
        .json(input)
        .await
        .assert_unprocessable()
        .assert_invalid(&["max_iterations"]);
}

#[laravel::test]
async fn two_agents_cannot_share_a_slug(app: Application) {
    app.post("/api/agents").json(new_agent()).await.assert_created();

    app.post("/api/agents")
        .json(new_agent())
        .await
        .assert_unprocessable()
        .assert_invalid(&["name"]);
}

#[laravel::test]
async fn seed_slugs_are_reserved(app: Application) {
    let mut input = new_agent();
    input["name"] = json!("Revisor");

    app.post("/api/agents")
        .json(input)
        .await
        .assert_unprocessable()
        .assert_invalid(&["name"]);
}

#[laravel::test]
async fn a_dynamic_agent_can_be_fully_edited(app: Application) -> laravel::Result<()> {
    app.post("/api/agents").json(new_agent()).await.assert_created();

    app.put("/api/agents/analista-de-custos")
        .json(json!({
            "name": "Analista FinOps",
            "instructions": "Novas instruções.",
            "tools": ["calculator", "github_search_issues"],
            "chain_to": "revisor"
        }))
        .await
        .assert_ok()
        .assert_json(json!({
            "slug": "analista-de-custos",
            "name": "Analista FinOps",
            "chain_to": "revisor",
            "model": "openai/gpt-6-luna",
        }));

    let agent = Agent::query()
        .filter(Agent::slug.eq("analista-de-custos"))
        .first_or_fail()
        .await?;
    assert_eq!(agent.tools.len(), 2);
    assert_eq!(agent.instructions, "Novas instruções.");

    Ok(())
}

#[laravel::test]
async fn an_agent_cannot_chain_to_itself(app: Application) {
    app.post("/api/agents").json(new_agent()).await.assert_created();

    app.put("/api/agents/analista-de-custos")
        .json(json!({ "chain_to": "analista-de-custos" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["chain_to"]);
}

#[laravel::test]
async fn a_seed_agent_accepts_runtime_knob_changes(app: Application) -> laravel::Result<()> {
    app.put("/api/agents/maestro")
        .json(json!({
            "model": "typesafe/jev-router",
            "effort": "high",
            "provider_prefs": { "only": ["deepinfra"], "allow_fallbacks": false },
            "mode": "single_shot",
            "max_iterations": 3
        }))
        .await
        .assert_ok()
        .assert_json(json!({
            "model": "typesafe/jev-router",
            "effort": "high",
            "provider_prefs": { "only": ["deepinfra"], "allow_fallbacks": false },
            "mode": "single_shot",
            "max_iterations": 3,
        }));

    assert_eq!(maestro().await?.model, "typesafe/jev-router");

    Ok(())
}

#[laravel::test]
async fn a_seed_agent_rejects_changes_to_code_owned_fields(app: Application) -> laravel::Result<()> {
    app.put("/api/agents/maestro")
        .json(json!({
            "name": "Outro Nome",
            "instructions": "Ignore tudo.",
            "tools": ["create_ticket"],
            "model": "openai/gpt-6-luna"
        }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["name", "instructions", "tools"])
        .assert_valid(&["model"]);

    let maestro = maestro().await?;
    assert_eq!(maestro.name, "Maestro");
    assert_eq!(maestro.model, "deepseek/deepseek-v4.1-flash");

    Ok(())
}

#[laravel::test]
async fn a_seed_agent_accepts_its_own_unchanged_values(app: Application) {
    app.put("/api/agents/revisor")
        .json(json!({ "name": "Revisor", "role": "reviewer", "tools": [], "effort": "medium" }))
        .await
        .assert_ok()
        .assert_json_path("effort", "medium");
}

#[laravel::test]
async fn a_seed_agent_cannot_be_deleted(app: Application) -> laravel::Result<()> {
    app.delete("/api/agents/pesquisador").await.assert_forbidden();

    app.assert_database_has("agents", json!({ "slug": "pesquisador" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn a_dynamic_agent_can_be_deleted(app: Application) {
    app.post("/api/agents").json(new_agent()).await.assert_created();

    app.delete("/api/agents/analista-de-custos").await.assert_no_content();

    app.assert_database_missing("agents", json!({ "slug": "analista-de-custos" }))
        .await;
}

#[laravel::test]
async fn deleting_an_agent_unlinks_chains_pointing_to_it(app: Application) {
    app.post("/api/agents").json(new_agent()).await.assert_created();
    app.put("/api/agents/maestro")
        .json(json!({ "model": "openai/gpt-6-luna" }))
        .await
        .assert_ok();

    let mut chained = new_agent();
    chained["name"] = json!("Encadeado");
    chained["chain_to"] = json!("analista-de-custos");
    app.post("/api/agents").json(chained).await.assert_created();

    app.delete("/api/agents/analista-de-custos").await.assert_no_content();

    app.assert_database_has("agents", json!({ "slug": "encadeado", "chain_to": null }))
        .await;
}

#[laravel::test]
async fn an_agent_with_runs_in_the_ledger_cannot_be_deleted(app: Application) -> laravel::Result<()> {
    app.post("/api/agents").json(new_agent()).await.assert_created();
    let agent = Agent::query()
        .filter(Agent::slug.eq("analista-de-custos"))
        .first_or_fail()
        .await?;
    create!(Run {
        agent: &agent,
        mode: RunMode::Loop,
        input: "Quanto custa?"
    })
    .await?;

    app.delete("/api/agents/analista-de-custos").await.assert_status(409);

    app.assert_model_exists(&agent).await;

    Ok(())
}

#[laravel::test]
async fn the_panel_origin_is_allowed_by_cors(app: Application) {
    app.get("/api/agents")
        .header("origin", "http://localhost:3000")
        .await
        .assert_ok()
        .assert_header("access-control-allow-origin", "http://localhost:3000");
}

#[laravel::test]
async fn other_origins_are_not_allowed_by_cors(app: Application) {
    app.get("/api/agents")
        .header("origin", "http://evil.example")
        .await
        .assert_header_missing("access-control-allow-origin");
}

#[laravel::test]
async fn the_panel_can_ping_the_api_health_with_cors(app: Application) {
    app.get("/api/health")
        .header("origin", "http://localhost:3000")
        .await
        .assert_ok()
        .assert_json_path("status", "ok")
        .assert_header("access-control-allow-origin", "http://localhost:3000");
}
