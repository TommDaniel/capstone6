//! Catalog of tool-capable models from OpenRouter's `/models`, cached for an hour. The panel uses it
//! to offer only compatible models; the provider uses it to send `reasoning.effort` only when accepted.

use laravel::cache;
use laravel::http::client;
use laravel::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::harness::settings::HarnessSettings;
use crate::models::Effort;

pub const JEV_ROUTER_MODEL: &str = "typesafe/jev-router";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub context_length: u64,
    pub price_in_per_m: f64,
    pub price_out_per_m: f64,
    pub supported_efforts: Option<Vec<Effort>>,
    pub supports_tools: bool,
}

pub async fn models(settings: &HarnessSettings) -> laravel::Result<Vec<ModelInfo>> {
    if settings.is_scripted() {
        return Ok(scripted_models());
    }

    let settings = settings.clone();

    cache::remember("openrouter:models:tools", 1.hours(), async move || {
        fetch_models(&settings).await
    })
    .await
}

/// An unknown model, or a catalog we cannot reach, means "don't send effort": safe by default.
pub async fn accepts_effort(settings: &HarnessSettings, model: &str, effort: Effort) -> bool {
    let Ok(models) = models(settings).await else {
        return false;
    };

    models
        .iter()
        .find(|info| info.id == model)
        .and_then(|info| info.supported_efforts.as_ref())
        .is_some_and(|efforts| efforts.contains(&effort))
}

async fn fetch_models(settings: &HarnessSettings) -> laravel::Result<Vec<ModelInfo>> {
    let url = format!("{}/models", settings.openrouter_base_url.trim_end_matches('/'));

    let payload: Value = client::get(url)
        .query([("supported_parameters", "tools")])
        .timeout(20.seconds())
        .ensure_successful()
        .await?
        .json()?;

    let mut models: Vec<ModelInfo> = payload
        .get("data")
        .and_then(Value::as_array)
        .map(|data| data.iter().filter_map(model_from_openrouter).collect())
        .unwrap_or_default();

    if !models.iter().any(|model| model.id == JEV_ROUTER_MODEL) {
        models.push(jev_router());
    }

    Ok(models)
}

pub fn model_from_openrouter(raw: &Value) -> Option<ModelInfo> {
    let id = raw.get("id")?.as_str()?.to_owned();
    let supported = raw.get("supported_parameters").and_then(Value::as_array);

    Some(ModelInfo {
        name: raw.get("name").and_then(Value::as_str).unwrap_or(&id).to_owned(),
        context_length: raw.get("context_length").and_then(Value::as_u64).unwrap_or(0),
        price_in_per_m: per_million(raw.pointer("/pricing/prompt")),
        price_out_per_m: per_million(raw.pointer("/pricing/completion")),
        supported_efforts: raw
            .pointer("/reasoning/supported_efforts")
            .and_then(|efforts| serde_json::from_value(efforts.clone()).ok()),
        supports_tools: supported.is_some_and(|params| params.iter().any(|param| param == "tools")),
        id,
    })
}

/// OpenRouter prices are USD per token, as strings ("0.00000011").
fn per_million(price: Option<&Value>) -> f64 {
    let per_token = match price {
        Some(Value::String(text)) => text.parse::<f64>().unwrap_or(0.0),
        Some(Value::Number(number)) => number.as_f64().unwrap_or(0.0),
        _ => 0.0,
    };

    (per_token * 1_000_000.0 * 10_000.0).round() / 10_000.0
}

fn jev_router() -> ModelInfo {
    ModelInfo {
        id: JEV_ROUTER_MODEL.into(),
        name: "Automático (JEV Router)".into(),
        context_length: 128_000,
        price_in_per_m: 0.0,
        price_out_per_m: 0.0,
        supported_efforts: None,
        supports_tools: true,
    }
}

/// Fixed list for the keyless demo and tests: the four seed models plus the JEV Router (ADR 0008 prices).
fn scripted_models() -> Vec<ModelInfo> {
    let model = |id: &str, name: &str, context: u64, price_in: f64, price_out: f64, efforts: &[Effort]| ModelInfo {
        id: id.into(),
        name: name.into(),
        context_length: context,
        price_in_per_m: price_in,
        price_out_per_m: price_out,
        supported_efforts: Some(efforts.to_vec()),
        supports_tools: true,
    };
    let reasoning = [Effort::Low, Effort::Medium, Effort::High];

    vec![
        model(
            "deepseek/deepseek-v4.1-flash",
            "DeepSeek V4.1 Flash",
            128_000,
            0.11,
            0.34,
            &reasoning,
        ),
        model(
            "google/gemini-3.5-flash-lite",
            "Gemini 3.5 Flash Lite",
            1_000_000,
            0.15,
            1.25,
            &reasoning,
        ),
        model(
            "openai/gpt-6-luna",
            "GPT-6 Luna",
            256_000,
            0.05,
            0.25,
            &[Effort::Minimal, Effort::Low, Effort::Medium, Effort::High],
        ),
        model(
            "anthropic/claude-haiku-5.5",
            "Claude Haiku 5.5",
            200_000,
            0.10,
            0.50,
            &reasoning,
        ),
        jev_router(),
    ]
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn an_openrouter_model_is_mapped_with_prices_per_million() {
        let raw = json!({
            "id": "openai/gpt-6-luna", "name": "GPT-6 Luna", "context_length": 256000,
            "pricing": { "prompt": "0.00000005", "completion": "0.00000025" },
            "supported_parameters": ["tools", "reasoning"],
            "reasoning": { "supported_efforts": ["low", "medium", "high"] }
        });

        let model = model_from_openrouter(&raw).unwrap();

        assert_eq!(model.price_in_per_m, 0.05);
        assert_eq!(model.price_out_per_m, 0.25);
        assert!(model.supports_tools);
        assert_eq!(
            model.supported_efforts,
            Some(vec![Effort::Low, Effort::Medium, Effort::High])
        );
    }

    #[test]
    fn the_scripted_catalog_has_the_seed_models_and_the_jev_router() {
        let ids: Vec<String> = scripted_models().into_iter().map(|model| model.id).collect();

        assert!(ids.contains(&"deepseek/deepseek-v4.1-flash".to_owned()));
        assert!(ids.contains(&JEV_ROUTER_MODEL.to_owned()));
        assert_eq!(ids.len(), 5);
    }
}
