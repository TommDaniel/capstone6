use laravel::http::{Created, NoContent};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{Field, InvalidInput, RuleError, Sometimes, ValidationRule, invalid};

use crate::harness::tools::REGISTRY;
use crate::models::{Agent, AgentRole, Effort, ProviderPrefs, RunMode};

/// What the panel may set when creating a dynamic agent. The server owns `slug` and `is_seed`...
#[laravel::input(fills = Agent)]
#[validate(anyone)]
pub struct NewAgent {
    #[validate(required, max_length(80))]
    pub name: String,
    pub role: AgentRole,
    #[serde(default)]
    #[validate(max_length(500))]
    pub description: String,
    #[validate(required, max_length(20000))]
    pub instructions: String,
    #[validate(required, max_length(200))]
    pub model: String,
    pub effort: Effort,
    #[serde(default)]
    pub provider_prefs: ProviderPrefs,
    pub mode: RunMode,
    #[validate(required, min_value(1), max_value(12))]
    pub max_iterations: i32,
    #[serde(default)]
    #[validate(max_items(8), distinct, each(KnownTool))]
    pub tools: Vec<String>,
    #[serde(default)]
    pub is_delegable: bool,
    #[validate(exists(Agent::slug))]
    pub chain_to: Option<String>,
}

/// A partial update: fields left out keep their value. Seeds only accept the runtime knobs...
#[laravel::input(fills = Agent)]
#[validate(anyone)]
pub struct EditAgent {
    #[validate(required, max_length(80))]
    pub name: Sometimes<String>,
    pub role: Sometimes<AgentRole>,
    #[validate(max_length(500))]
    pub description: Sometimes<String>,
    #[validate(required, max_length(20000))]
    pub instructions: Sometimes<String>,
    #[validate(required, max_length(200))]
    pub model: Sometimes<String>,
    pub effort: Sometimes<Effort>,
    pub provider_prefs: Sometimes<ProviderPrefs>,
    pub mode: Sometimes<RunMode>,
    #[validate(required, min_value(1), max_value(12))]
    pub max_iterations: Sometimes<i32>,
    #[validate(max_items(8), distinct, each(KnownTool))]
    pub tools: Sometimes<Vec<String>>,
    pub is_delegable: Sometimes<bool>,
    #[validate(exists(Agent::slug))]
    pub chain_to: Sometimes<Option<String>>,
}

/// Seed slugs stay reserved even before the seeder runs, so a seed never overwrites a user's agent...
const SEED_SLUGS: [&str; 4] = ["maestro", "pesquisador", "operador", "revisor"];

/// Only tools in the harness's `ToolRegistry` may be granted to an agent...
pub struct KnownTool;

impl ValidationRule for KnownTool {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value.and_then(|value| value.as_str()) {
            Some(name) if REGISTRY.has(name) => Ok(()),
            _ => Err(field.reject("Tool desconhecida: use apenas tools do registro.")),
        }
    }
}

pub async fn index() -> laravel::Result<Json<Vec<Agent>>> {
    let agents = Agent::query()
        .order_by(Agent::is_seed.desc())
        .order_by(Agent::id)
        .get()
        .await?;

    Ok(Json(agents))
}

pub async fn show(agent: Agent) -> Json<Agent> {
    Json(agent)
}

pub async fn store(Valid(input): Valid<NewAgent>) -> laravel::Result<Created<Agent>> {
    let slug = available_slug(&input.name).await?;

    let agent = create!(Agent { slug, ..input }).await?;

    Ok(Created(agent))
}

pub async fn update(mut agent: Agent, Valid(input): Valid<EditAgent>) -> laravel::Result<Json<Agent>> {
    if agent.is_seed {
        reject_locked_changes(&agent, &input)?;
    }

    if input
        .chain_to
        .present()
        .is_some_and(|slug| slug.as_deref() == Some(agent.slug.as_str()))
    {
        invalid!(chain_to => "Um agente não pode disparar a si mesmo em cadeia.");
    }

    update!(agent { ..input }).await?;

    Ok(Json(agent))
}

pub async fn destroy(agent: Agent) -> laravel::Result<NoContent> {
    if agent.is_seed {
        laravel::abort!(403, "Agentes semente não podem ser removidos.");
    }

    if agent.runs().exists().await? {
        laravel::abort!(409, "Este agente já tem runs no ledger e não pode ser removido.");
    }

    update!(Agent::query().filter(Agent::chain_to.eq(&agent.slug)) {
        chain_to: None::<String>,
    })
    .await?;

    agent.delete().await?;

    Ok(NoContent)
}

async fn available_slug(name: &str) -> laravel::Result<String> {
    let slug = name.ascii().slug();

    if slug.is_empty() {
        invalid!(name => "O nome precisa ter ao menos uma letra ou número.");
    }

    if SEED_SLUGS.contains(&slug.as_str()) || Agent::query().filter(Agent::slug.eq(&slug)).exists().await? {
        invalid!(name => "Já existe um agente com esse nome.");
    }

    Ok(slug)
}

/// Seeds are versioned in code (ADR 0004): only model, effort, provider, mode and limits change...
fn reject_locked_changes(agent: &Agent, input: &EditAgent) -> laravel::Result<()> {
    let changed = [
        ("name", changes(&input.name, &agent.name)),
        ("role", changes(&input.role, &agent.role)),
        ("description", changes(&input.description, &agent.description)),
        ("instructions", changes(&input.instructions, &agent.instructions)),
        ("tools", changes(&input.tools, &agent.tools)),
        ("is_delegable", changes(&input.is_delegable, &agent.is_delegable)),
        ("chain_to", changes(&input.chain_to, &agent.chain_to)),
    ];

    let mut errors = InvalidInput::new();

    for (field, _) in changed.iter().filter(|(_, changed)| *changed) {
        errors.add(
            *field,
            "Agentes semente só permitem alterar modelo, effort, provedor, modo e limite de iterações.",
        );
    }

    if errors.is_empty() {
        return Ok(());
    }

    Err(errors.into())
}

fn changes<T: PartialEq>(sent: &Sometimes<T>, current: &T) -> bool {
    sent.present().is_some_and(|value| value != current)
}
