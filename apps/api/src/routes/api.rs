use laravel::prelude::*;
use laravel::routing::resource;
use serde_json::json;

use crate::http::handlers::{
    agents, approval_decisions, approvals, knowledge_documents, knowledge_search, memories, models, run_cancellations,
    run_events, runs, tools,
};

pub fn routes(route: &mut Router) {
    // `/up` is answered by the framework kernel outside the middleware stack (no CORS), so the panel pings this one...
    route.get("/health", async || Json(json!({ "status": "ok" })));
    resource!(agents);
    resource!(runs::{index, show, store});
    route.get("/runs/{run}/events", run_events::index);
    route.post("/runs/{run}/cancel", run_cancellations::store);
    route.get("/approvals", approvals::index);
    route.post("/approvals/{approval}/approve", approval_decisions::approve);
    route.post("/approvals/{approval}/deny", approval_decisions::deny);
    route.get("/tools", tools::index);
    route.get("/models", models::index);
    route.get("/knowledge/documents", knowledge_documents::index);
    route.post("/knowledge/documents", knowledge_documents::store);
    route.delete("/knowledge/documents/{document}", knowledge_documents::destroy);
    route.get("/knowledge/search", knowledge_search::index);
    route.get("/memories", memories::index);
    route.post("/memories", memories::store);
    route.delete("/memories/{memory}", memories::destroy);
}
