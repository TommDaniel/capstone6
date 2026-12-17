use laravel::prelude::*;

use crate::harness::catalog::{self, ModelInfo};
use crate::harness::settings::HarnessSettings;

/// Tool-capable models from OpenRouter (cached 1h); a fixed list in scripted mode.
pub async fn index() -> laravel::Result<Json<Vec<ModelInfo>>> {
    let models = catalog::models(&HarnessSettings::current()).await?;

    Ok(Json(models))
}
