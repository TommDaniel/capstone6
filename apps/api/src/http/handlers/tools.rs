use laravel::prelude::*;

use crate::harness::tools::{REGISTRY, ToolInfo};

pub async fn index() -> Json<Vec<ToolInfo>> {
    Json(REGISTRY.infos())
}
