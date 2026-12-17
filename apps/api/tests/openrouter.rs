//! The real strategies (`OpenRouterProvider`, `JevRouter` → `LlmRouter`) against a faked
//! OpenRouter: no network, but the exact request/response formats go through the loop.

use app::harness::Harness;
use app::models::{Agent, Run, RunStatus, RunStep, StepKind};
use laravel::http::client::{self, Request};
use laravel::model::create;
use laravel::testing::prelude::*;
use serde_json::Value;

const JEV: &str = "~typesafe/jev-latest";

fn real_provider() -> Application {
    app::testing::configure()
        .with_env("LLM_PROVIDER", "openrouter")
        .with_env("OPENROUTER_API_KEY", "test-key")
        .with_env("OPENROUTER_BASE_URL", "https://openrouter.test/api/v1")
        .create()
}

fn completion(message: Value, finish_reason: &str) -> client::FakeResponse {
    client::response().json(json!({
        "model": "fake",
        "provider": "FakeUpstream",
        "choices": [{ "finish_reason": finish_reason, "message": message }],
        "usage": { "prompt_tokens": 50, "completion_tokens": 10, "cost": 0.0001 }
    }))
}

fn tool_call(name: &str, arguments: Value) -> client::FakeResponse {
    completion(
        json!({ "content": null, "tool_calls": [{ "id": format!("call_{name}"), "type": "function",
                "function": { "name": name, "arguments": arguments.to_string() } }] }),
        "tool_calls",
    )
}

fn answer(text: &str) -> client::FakeResponse {
    completion(json!({ "content": text }), "stop")
}

fn last_role(request: &Request) -> String {
    request.data()["messages"]
        .as_array()
        .and_then(|messages| messages.last())
        .and_then(|message| message["role"].as_str())
        .unwrap_or_default()
        .to_owned()
}

/// A tiny fake "model" per agent: the specialist computes, the Maestro delegates, the reviewer approves.
fn fake_openrouter(jev: client::FakeResponse) -> client::HttpFake {
    client::fake()
        .with(
            "openrouter.test/api/v1/models*",
            json!({ "data": [{ "id": "openai/gpt-6-luna", "supported_parameters": ["tools"],
                               "pricing": { "prompt": "0", "completion": "0" },
                               "reasoning": { "supported_efforts": ["low"] } }] }),
        )
        .with("openrouter.test/api/v1/chat/completions", move |request: &Request| {
            let model = request.data()["model"].as_str().unwrap_or_default().to_owned();
            let answered = last_role(request) == "tool";

            match (model.as_str(), answered) {
                (JEV, _) => jev.clone(),
                ("openai/gpt-6-luna", false) => tool_call("calculator", json!({ "expression": "2*3" })),
                ("openai/gpt-6-luna", true) => answer("2*3 = 6"),
                ("deepseek/deepseek-v4.1-flash", false) => tool_call(
                    "delegate_to_agent",
                    json!({ "agent": "operador", "task": "quanto é 2*3?" }),
                ),
                ("deepseek/deepseek-v4.1-flash", true) => answer("O Operador calculou: 6."),
                _ => answer("Aprovada."),
            }
        })
        .prevent_stray_requests()
}

async fn start(slug: &str, input: &str) -> laravel::Result<Run> {
    let agent = Agent::query().filter(Agent::slug.eq(slug)).first_or_fail().await?;
    let run = create!(Run {
        agent: &agent,
        mode: agent.mode,
        input
    })
    .await?;

    Harness::from_config().execute(run.id).await
}

async fn step(run_id: i64, kind: StepKind) -> laravel::Result<RunStep> {
    RunStep::query()
        .filter(RunStep::run_id.eq(run_id))
        .filter(RunStep::kind.eq(kind))
        .order_by(RunStep::seq)
        .first_or_fail()
        .await
}

#[laravel::test(app = real_provider)]
async fn the_openrouter_provider_drives_the_loop(_app: Application) -> laravel::Result<()> {
    let http = fake_openrouter(answer("{}"));

    let run = start("operador", "quanto é 2*3?").await?;

    assert_eq!(run.status, RunStatus::Succeeded);
    assert_eq!(run.output.as_deref(), Some("2*3 = 6"));
    assert_eq!(run.tokens_in, 100);
    assert_eq!(run.cost_usd.to_f64(), Some(0.0002));

    let llm = step(run.id, StepKind::LlmCall).await?;
    assert_eq!(llm.payload["provider"], "FakeUpstream");
    assert_eq!(
        llm.payload["tool_calls"][0]["arguments"],
        json!({ "expression": "2*3" })
    );

    http.assert_sent(|request| {
        request.data()["reasoning"]["effort"] == "low"
            && request.data()["tools"][0]["type"] == "function"
            && request.has_header("authorization", "Bearer test-key")
    });
    http.assert_sent(|request| {
        request.data()["messages"].as_array().is_some_and(|messages| {
            messages
                .iter()
                .any(|message| message["role"] == "tool" && message["tool_call_id"] == "call_calculator")
        })
    });

    Ok(())
}

#[laravel::test(app = real_provider)]
async fn the_maestro_routes_with_jev(_app: Application) -> laravel::Result<()> {
    let jev = client::response().json(json!({ "decisions": [{ "choice": "operador", "probability": 0.87 }] }));
    let _http = fake_openrouter(jev);

    let run = start("maestro", "Quanto dá 2*3?").await?;

    assert_eq!(run.status, RunStatus::Succeeded);
    let routing = step(run.id, StepKind::Routing).await?;
    assert_eq!(routing.payload["router"], "jev");
    assert_eq!(routing.payload["chosen"], "operador");
    assert_eq!(routing.payload["confidence"], 0.87);
    assert_eq!(routing.payload["fallback_reason"], Value::Null);

    Ok(())
}

#[laravel::test(app = real_provider)]
async fn a_failing_jev_falls_back_to_the_maestros_llm(_app: Application) -> laravel::Result<()> {
    let _http = fake_openrouter(
        client::response()
            .status(503)
            .json(json!({ "error": { "message": "down" } })),
    );

    let run = start("maestro", "Quanto dá 2*3?").await?;

    assert_eq!(run.status, RunStatus::Succeeded);
    let routing = step(run.id, StepKind::Routing).await?;
    assert_eq!(routing.payload["router"], "llm");
    assert_eq!(routing.payload["chosen"], "operador");
    assert_eq!(
        routing.payload["fallback_reason"],
        "JEV respondeu 503 Service Unavailable"
    );

    let children = Run::query().filter(Run::parent_run_id.eq(run.id)).count().await?;
    assert_eq!(children, 2, "handoff child + chained reviewer");

    Ok(())
}

#[laravel::test(app = real_provider)]
async fn a_low_confidence_jev_choice_is_not_trusted(_app: Application) -> laravel::Result<()> {
    let jev = client::response().json(json!({ "decisions": [{ "choice": "pesquisador", "probability": 0.2 }] }));
    let _http = fake_openrouter(jev);

    let run = start("maestro", "Quanto dá 2*3?").await?;

    let routing = step(run.id, StepKind::Routing).await?;
    assert_eq!(routing.payload["router"], "llm");
    assert_eq!(routing.payload["chosen"], "operador");
    assert_eq!(routing.payload["fallback_reason"], "confiança do JEV baixa (0.20)");

    Ok(())
}

#[laravel::test(app = real_provider)]
async fn a_provider_error_fails_the_run_with_an_error_step(_app: Application) -> laravel::Result<()> {
    let _http = client::fake()
        .with(
            "openrouter.test/api/v1/chat/completions",
            client::response()
                .status(401)
                .json(json!({ "error": { "message": "No auth credentials found" } })),
        )
        .with("openrouter.test/api/v1/models*", json!({ "data": [] }))
        .prevent_stray_requests();

    let run = start("operador", "oi").await?;

    assert_eq!(run.status, RunStatus::Failed);
    assert!(run.error.unwrap_or_default().contains("No auth credentials found"));
    step(run.id, StepKind::Error).await?;

    Ok(())
}
