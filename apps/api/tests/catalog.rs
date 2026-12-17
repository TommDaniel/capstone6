use laravel::testing::prelude::*;

#[laravel::test]
async fn the_tool_registry_is_listed(app: Application) {
    app.get("/api/tools")
        .await
        .assert_ok()
        .assert_json_count(8)
        .assert_json(json!([
            { "name": "delegate_to_agent", "is_sensitive": false },
            { "name": "recall_memory" },
            { "name": "search_knowledge" },
            { "name": "fetch_url", "input_schema": { "required": ["url"] } },
            { "name": "remember_fact" },
            { "name": "calculator", "input_schema": { "type": "object" } },
            { "name": "github_search_issues" },
            { "name": "create_ticket", "is_sensitive": true },
        ]));
}

#[laravel::test]
async fn the_scripted_model_list_has_the_seed_models_and_the_jev_router(app: Application) {
    app.get("/api/models")
        .await
        .assert_ok()
        .assert_json_count(5)
        .assert_json(json!([
            { "id": "deepseek/deepseek-v4.1-flash", "supports_tools": true, "price_in_per_m": 0.11 },
            { "id": "google/gemini-3.5-flash-lite" },
            { "id": "openai/gpt-6-luna" },
            { "id": "anthropic/claude-haiku-5.5" },
            { "id": "typesafe/jev-router", "name": "Automático (JEV Router)", "supported_efforts": null },
        ]));
}

fn real_provider() -> Application {
    app::testing::configure()
        .with_env("LLM_PROVIDER", "openrouter")
        .with_env("OPENROUTER_BASE_URL", "https://openrouter.test/api/v1")
        .create()
}

#[laravel::test(app = real_provider)]
async fn the_openrouter_model_list_keeps_only_what_we_need(app: Application) {
    let http = laravel::http::client::fake()
        .with(
            "openrouter.test/api/v1/models*",
            json!({ "data": [{
                "id": "openai/gpt-6-luna", "name": "GPT-6 Luna", "context_length": 256000,
                "pricing": { "prompt": "0.00000005", "completion": "0.00000025" },
                "supported_parameters": ["tools", "reasoning"],
                "reasoning": { "supported_efforts": ["low", "high"] }
            }]}),
        )
        .prevent_stray_requests();

    app.get("/api/models").await.assert_ok().assert_json(json!([
        { "id": "openai/gpt-6-luna", "price_in_per_m": 0.05, "price_out_per_m": 0.25,
          "supported_efforts": ["low", "high"], "supports_tools": true },
        { "id": "typesafe/jev-router" },
    ]));

    http.assert_sent(|request| request.url().contains("supported_parameters=tools"));
}
