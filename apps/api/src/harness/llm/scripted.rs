use std::sync::LazyLock;

use async_trait::async_trait;
use serde::Deserialize;
use serde_json::Value;

use super::template::Scope;
use super::{ChatMessage, ChatRequest, ChatResponse, LlmError, LlmProvider, Role, ToolCall, Usage};

/// A deterministic "LLM" driven by the JSON scenarios in `resources/scenarios/` (ADR 0011).
/// It is stateless: the turn to play is the number of assistant messages after the current user
/// message, so a run rebuilt from the ledger after a pause continues exactly where it stopped, and
/// a run that continues an earlier conversation (soft memory) starts its own scenario from turn 1.
/// Texts and tool arguments may use placeholders filled from the request (`template.rs`).
pub struct ScriptedProvider {
    scenarios: &'static [Scenario],
}

#[derive(Clone, Debug, Deserialize)]
pub struct Scenario {
    pub name: String,
    /// Agent slug, or `*` for any agent.
    pub agent: String,
    /// Text the input must contain; `None` marks the agent's default scenario.
    #[serde(default)]
    pub trigger: Option<String>,
    /// Keep replaying the last turn forever (used to prove the iteration limit).
    #[serde(default)]
    pub repeat_last: bool,
    pub turns: Vec<Turn>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Turn {
    #[serde(default)]
    pub content: Option<String>,
    /// Played instead of `content` when the previous tool result failed (e.g. a human denied it).
    #[serde(default)]
    pub content_if_error: Option<String>,
    /// Played instead of `content` when one of its placeholders has no value (e.g. no RAG hit).
    #[serde(default)]
    pub content_if_unresolved: Option<String>,
    #[serde(default)]
    pub tool_calls: Vec<ScriptedCall>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct ScriptedCall {
    pub name: String,
    pub arguments: Value,
}

const SCENARIO_FILES: [&str; 17] = [
    include_str!("../../../resources/scenarios/args_invalidos.json"),
    include_str!("../../../resources/scenarios/calc.json"),
    include_str!("../../../resources/scenarios/ticket.json"),
    include_str!("../../../resources/scenarios/issues.json"),
    include_str!("../../../resources/scenarios/fetch.json"),
    include_str!("../../../resources/scenarios/loop_infinito.json"),
    include_str!("../../../resources/scenarios/delegar.json"),
    include_str!("../../../resources/scenarios/vazar_pii.json"),
    include_str!("../../../resources/scenarios/rag.json"),
    include_str!("../../../resources/scenarios/lembrar.json"),
    include_str!("../../../resources/scenarios/recordar.json"),
    include_str!("../../../resources/scenarios/memoria.json"),
    include_str!("../../../resources/scenarios/continuar.json"),
    include_str!("../../../resources/scenarios/chamado_contato.json"),
    include_str!("../../../resources/scenarios/maestro_padrao.json"),
    include_str!("../../../resources/scenarios/revisor_padrao.json"),
    include_str!("../../../resources/scenarios/padrao.json"),
];

static SCENARIOS: LazyLock<Vec<Scenario>> = LazyLock::new(|| {
    SCENARIO_FILES
        .iter()
        .filter_map(|file| match serde_json::from_str(file) {
            Ok(scenario) => Some(scenario),
            Err(error) => {
                tracing::error!(%error, "invalid scripted scenario");
                None
            }
        })
        .collect()
});

impl ScriptedProvider {
    pub fn new() -> Self {
        Self { scenarios: &SCENARIOS }
    }

    pub fn scenarios(&self) -> &[Scenario] {
        self.scenarios
    }

    /// Trigger scenarios first (file order), then the agent's default, then the catch-all default.
    pub fn scenario_for(&self, agent: &str, input: &str) -> Option<&Scenario> {
        let for_agent = |scenario: &&Scenario| scenario.agent == agent || scenario.agent == "*";

        self.scenarios
            .iter()
            .filter(for_agent)
            .find(|scenario| {
                scenario
                    .trigger
                    .as_deref()
                    .is_some_and(|trigger| input.contains(trigger))
            })
            .or_else(|| self.default_for(agent))
    }

    fn default_for(&self, agent: &str) -> Option<&Scenario> {
        let defaults = || self.scenarios.iter().filter(|scenario| scenario.trigger.is_none());

        defaults()
            .find(|scenario| scenario.agent == agent)
            .or_else(|| defaults().find(|scenario| scenario.agent == "*"))
    }
}

impl Default for ScriptedProvider {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl LlmProvider for ScriptedProvider {
    fn name(&self) -> &'static str {
        "scripted"
    }

    async fn complete(&self, request: &ChatRequest) -> Result<ChatResponse, LlmError> {
        let input = Scope::new(&request.agent_slug, None, &request.messages)
            .input()
            .to_owned();
        let scenario = self
            .scenario_for(&request.agent_slug, &input)
            .ok_or_else(|| LlmError::NoScenario(request.agent_slug.clone()))?;

        let scope = Scope::new(&request.agent_slug, scenario.trigger.as_deref(), &request.messages);

        Ok(play(scenario, turns_played(&request.messages), request, &scope))
    }
}

/// Assistant turns after the current (last) user message.
fn turns_played(messages: &[ChatMessage]) -> usize {
    let current = messages
        .iter()
        .rposition(|message| message.role == Role::User)
        .map_or(0, |index| index + 1);

    messages[current..]
        .iter()
        .filter(|message| message.role == Role::Assistant)
        .count()
}

fn play(scenario: &Scenario, index: usize, request: &ChatRequest, scope: &Scope) -> ChatResponse {
    let turn = pick_turn(scenario, index);
    let tool_calls: Vec<ToolCall> = match (turn, request.allow_tools) {
        (Some(turn), true) => calls_of(scenario, index, turn, scope),
        _ => Vec::new(),
    };

    let content = turn
        .and_then(|turn| turn_text(turn, last_tool_failed(&request.messages), scope))
        .or_else(|| turn.is_none().then(|| "Fim do roteiro de demonstração.".to_owned()));

    ChatResponse {
        usage: fake_usage(&request.messages, content.as_deref(), tool_calls.len()),
        finish_reason: if tool_calls.is_empty() { "stop" } else { "tool_calls" }.to_owned(),
        content,
        tool_calls,
        provider: Some("scripted".into()),
        model: request.model.clone(),
        effort: request.effort,
    }
}

fn pick_turn(scenario: &Scenario, index: usize) -> Option<&Turn> {
    match scenario.turns.get(index) {
        Some(turn) => Some(turn),
        None if scenario.repeat_last => scenario.turns.last(),
        None => None,
    }
}

fn calls_of(scenario: &Scenario, index: usize, turn: &Turn, scope: &Scope) -> Vec<ToolCall> {
    turn.tool_calls
        .iter()
        .enumerate()
        .map(|(position, call)| ToolCall {
            id: format!("call_{}_{}_{}", scenario.name, index + 1, position + 1),
            name: call.name.clone(),
            arguments: scope.render_value(&call.arguments),
        })
        .collect()
}

/// Error text after a failed tool; otherwise `content`, or `content_if_unresolved` when a
/// placeholder of `content` has no value.
fn turn_text(turn: &Turn, last_tool_failed: bool, scope: &Scope) -> Option<String> {
    if last_tool_failed && let Some(text) = &turn.content_if_error {
        return scope.render(text).or_else(|| Some(text.clone()));
    }

    let content = turn.content.as_deref()?;

    scope.render(content).or_else(|| {
        let fallback = turn.content_if_unresolved.as_deref().unwrap_or(content);
        Some(scope.render(fallback).unwrap_or_else(|| fallback.to_owned()))
    })
}

fn last_tool_failed(messages: &[ChatMessage]) -> bool {
    let Some(last) = messages.last().filter(|message| message.role == Role::Tool) else {
        return false;
    };

    last.content
        .as_deref()
        .and_then(|content| serde_json::from_str::<Value>(content).ok())
        .is_some_and(|result| result.get("ok") == Some(&Value::Bool(false)))
}

/// Deterministic, roughly realistic token counts (≈ 4 characters per token), zero cost.
fn fake_usage(messages: &[ChatMessage], content: Option<&str>, tool_calls: usize) -> Usage {
    let prompt_chars: usize = messages
        .iter()
        .map(|message| message.content.as_deref().map_or(0, str::len) + 40 * message.tool_calls.len())
        .sum();

    Usage {
        tokens_in: (prompt_chars / 4) as u32 + 20,
        tokens_out: (content.map_or(0, str::len) / 4) as u32 + 12 * tool_calls as u32 + 5,
        cost_usd: 0.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_scenario_file_parses() {
        assert_eq!(ScriptedProvider::new().scenarios().len(), SCENARIO_FILES.len());
    }

    #[test]
    fn a_trigger_wins_over_the_default() {
        let provider = ScriptedProvider::new();

        assert_eq!(provider.scenario_for("operador", "#calc 2+2").unwrap().name, "calc");
        assert_eq!(provider.scenario_for("operador", "bom dia").unwrap().name, "padrao");
        assert_eq!(
            provider.scenario_for("revisor", "qualquer").unwrap().name,
            "revisor_padrao"
        );
    }

    #[test]
    fn only_turns_after_the_current_message_count() {
        let earlier = vec![
            ChatMessage::user("oi"),
            ChatMessage::assistant(Some("olá".into()), vec![]),
            ChatMessage::user("#calc 1+1"),
        ];

        assert_eq!(turns_played(&earlier), 0);
        assert_eq!(turns_played(&[ChatMessage::system("x")]), 0);
    }

    #[test]
    fn a_trigger_only_matches_its_agent() {
        let provider = ScriptedProvider::new();

        assert_eq!(
            provider.scenario_for("pesquisador", "#calc 2+2").unwrap().name,
            "padrao"
        );
    }
}
