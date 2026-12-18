//! Hard memory over HTTP: manual facts, PII/secret masking before storage, deduplication, the
//! per-agent filter and deletion.

use app::models::Memory;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_fact_is_stored_for_an_agent(app: Application) -> laravel::Result<()> {
    let response = app
        .post("/api/memories")
        .json(json!({ "agent_slug": "pesquisador", "content": "O deploy de produção acontece às sextas." }))
        .await;

    response.assert_created().assert_json(json!({
        "agent_slug": "pesquisador",
        "content": "O deploy de produção acontece às sextas.",
        "source_run_id": null,
    }));
    response.assert_json_structure(json!(["id", "agent_slug", "content", "source_run_id", "created_at"]));

    let memory = Memory::query().first_or_fail().await?;
    assert!(memory.embedding.is_some());

    Ok(())
}

#[laravel::test]
async fn pii_and_secrets_are_masked_before_the_fact_is_stored(app: Application) -> laravel::Result<()> {
    app.post("/api/memories")
        .json(json!({
            "agent_slug": "pesquisador",
            "content": "O contato do cliente é maria@empresa.com.br, CPF 123.456.789-09, token: abcdef123456",
        }))
        .await
        .assert_created();

    let stored = Memory::query().first_or_fail().await?.content;
    assert!(!stored.contains("maria@empresa.com.br"), "{stored}");
    assert!(!stored.contains("123.456.789-09"), "{stored}");
    assert!(!stored.contains("abcdef123456"), "{stored}");
    assert!(
        stored.contains("[e-mail oculto]") && stored.contains("[CPF oculto]"),
        "{stored}"
    );

    Ok(())
}

#[laravel::test]
async fn a_repeated_fact_is_not_duplicated(app: Application) -> laravel::Result<()> {
    let fact = json!({ "agent_slug": "pesquisador", "content": "O deploy de produção acontece às sextas." });
    app.post("/api/memories").json(fact.clone()).await.assert_created();

    app.post("/api/memories")
        .json(fact)
        .await
        .assert_unprocessable()
        .assert_invalid(&["content"]);

    // The same fact for another agent is another agent's memory.
    app.post("/api/memories")
        .json(json!({ "agent_slug": "maestro", "content": "O deploy de produção acontece às sextas." }))
        .await
        .assert_created();

    assert_eq!(Memory::query().count().await?, 2);

    Ok(())
}

#[laravel::test]
async fn memories_are_validated(app: Application) {
    app.post("/api/memories")
        .json(json!({ "agent_slug": "fantasma", "content": "oi" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["agent_slug", "content"]);
}

#[laravel::test]
async fn memories_are_listed_per_agent_newest_first(app: Application) {
    for (agent, content) in [
        ("pesquisador", "A base de conhecimento fica no Postgres."),
        ("maestro", "O usuário prefere respostas curtas."),
        ("pesquisador", "O JEV roteia os pedidos do Maestro."),
    ] {
        app.post("/api/memories")
            .json(json!({ "agent_slug": agent, "content": content }))
            .await
            .assert_created();
    }

    app.get("/api/memories?agent=pesquisador")
        .await
        .assert_ok()
        .assert_json_count(2)
        .assert_json_path("0.content", "O JEV roteia os pedidos do Maestro.");

    app.get("/api/memories").await.assert_ok().assert_json_count(3);
}

#[laravel::test]
async fn a_memory_can_be_deleted(app: Application) -> laravel::Result<()> {
    let id = app
        .post("/api/memories")
        .json(json!({ "agent_slug": "pesquisador", "content": "Fato temporário de teste." }))
        .await
        .json()["id"]
        .as_i64()
        .unwrap();

    app.delete(format!("/api/memories/{id}")).await.assert_no_content();
    app.delete(format!("/api/memories/{id}")).await.assert_not_found();
    assert_eq!(Memory::query().count().await?, 0);

    Ok(())
}
