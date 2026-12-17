use laravel::prelude::*;
use laravel::routing::resource;
use serde_json::json;

use crate::http::handlers::{agents, runs};

pub fn routes(route: &mut Router) {
    // `/up` is answered by the framework kernel outside the middleware stack (no CORS), so the panel pings this one...
    route.get("/health", async || Json(json!({ "status": "ok" })));
    resource!(agents);
    resource!(runs::{index, show});
}
