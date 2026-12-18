//! What a run remembers before its first model call (ARQUITETURA §4):
//! - **hard memory**: the agent's facts most similar to the input go into the system prompt
//!   (step `memory/recall`);
//! - **soft memory between runs**: a run that continues another (`previous_run_id`) gets the
//!   earlier conversation, rebuilt from the ledger of the chain of runs: the last N messages verbatim
//!   and an extractive summary of the older ones (step `memory/soft_window`).
//!
//! A run resumed after HITL recomputes the soft window (earlier runs are finished, so it is the
//! same) and reads the recalled facts back from its own ledger (new facts may exist by then).

use crate::harness::Harness;
use crate::harness::llm::{ChatMessage, Role};
use crate::harness::steps::{MemoryOperation, StepPayload, shorten};
use crate::harness::tools::recall_step;
use crate::knowledge::memories::{self, AUTO_RECALL_LIMIT};
use crate::models::{Agent, Run, RunStep, StepKind};

/// How far back a conversation is followed (a guard, not a product limit).
const MAX_CHAIN_RUNS: usize = 20;
/// Characters kept from each message in the extractive summary.
const SUMMARY_SENTENCE_CHARS: usize = 140;
/// Characters of each verbatim message shown in the `soft_window` step.
const PREVIEW_CHARS: usize = 200;

/// The parts of the context that come from memory, ready for the `ContextBuilder`.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Recollection {
    pub facts: Vec<String>,
    pub summary: Option<String>,
    pub earlier: Vec<ChatMessage>,
}

/// The earlier conversation split into a verbatim window and a summary of what came before it.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct SoftWindow {
    pub summary: Option<String>,
    pub recent: Vec<ChatMessage>,
    pub total: usize,
}

impl Harness {
    /// Recalls facts and the earlier conversation for a fresh run, recording both in the ledger.
    pub(crate) async fn recollect(&self, run: &Run, agent: &Agent, input: &str) -> laravel::Result<Recollection> {
        let soft = self.soft_window(run).await?;
        if soft.total > 0 {
            self.bus.step(run.id, soft_window_step(run, &soft)).await?;
        }

        let recalled = memories::recall(self.embedder.as_ref(), agent.id, input, AUTO_RECALL_LIMIT).await?;
        let facts: Vec<String> = recalled.into_iter().map(|fact| fact.content).collect();
        if !facts.is_empty() {
            self.bus.step(run.id, recall_step(&facts)).await?;
        }

        Ok(Recollection {
            facts,
            summary: soft.summary,
            earlier: soft.recent,
        })
    }

    /// The same recollection for a run resumed from the ledger (nothing is recorded again).
    pub(crate) async fn recollect_from_ledger(&self, run: &Run, steps: &[RunStep]) -> laravel::Result<Recollection> {
        let soft = self.soft_window(run).await?;

        Ok(Recollection {
            facts: recalled_facts(steps),
            summary: soft.summary,
            earlier: soft.recent,
        })
    }

    async fn soft_window(&self, run: &Run) -> laravel::Result<SoftWindow> {
        let messages = earlier_messages(run).await?;

        Ok(window(messages, self.settings.soft_memory_window))
    }
}

/// The conversation of every earlier run of the chain, oldest first: each run's input (user) and
/// final output (assistant), straight from the ledger.
async fn earlier_messages(run: &Run) -> laravel::Result<Vec<ChatMessage>> {
    let mut runs = Vec::new();
    let mut next = run.previous_run_id;

    while let Some(id) = next.filter(|_| runs.len() < MAX_CHAIN_RUNS) {
        let Some(previous) = Run::find(id).await? else {
            break;
        };
        next = previous.previous_run_id;
        runs.push(previous);
    }

    let mut messages = Vec::new();
    for previous in runs.iter().rev() {
        let steps = previous.steps().order_by(RunStep::seq).get().await?;
        messages.extend(steps.iter().filter_map(exchange_message));
    }

    Ok(messages)
}

fn exchange_message(step: &RunStep) -> Option<ChatMessage> {
    let text = step.payload["text"].as_str()?.to_owned();

    match step.kind {
        StepKind::Input => Some(ChatMessage::user(text)),
        StepKind::Output => Some(ChatMessage::assistant(Some(text), Vec::new())),
        _ => None,
    }
}

/// The last `size` messages verbatim; the older ones become an extractive summary (first sentence
/// of each, no LLM involved: deterministic, free and testable).
pub fn window(messages: Vec<ChatMessage>, size: usize) -> SoftWindow {
    let total = messages.len();
    let split = total.saturating_sub(size);
    let (older, recent) = messages.split_at(split);

    let summary = (!older.is_empty()).then(|| {
        let lines: Vec<String> = older.iter().map(|message| format!("- {}", line_of(message))).collect();
        format!(
            "Resumo extrativo de {} mensagem(ns) anteriores:\n{}",
            older.len(),
            lines.join("\n")
        )
    });

    SoftWindow {
        summary,
        recent: recent.to_vec(),
        total,
    }
}

fn line_of(message: &ChatMessage) -> String {
    let speaker = if message.role == Role::User {
        "Usuário"
    } else {
        "Agente"
    };
    let text = message.content.as_deref().unwrap_or_default();

    format!("{speaker}: {}", shorten(first_sentence(text), SUMMARY_SENTENCE_CHARS))
}

/// A window message as shown in the `soft_window` step (whole text, cut for the timeline).
fn preview(message: &ChatMessage) -> String {
    let speaker = if message.role == Role::User {
        "Usuário"
    } else {
        "Agente"
    };

    format!(
        "{speaker}: {}",
        shorten(message.content.as_deref().unwrap_or_default(), PREVIEW_CHARS)
    )
}

fn first_sentence(text: &str) -> &str {
    let text = text.trim();
    let end = text
        .char_indices()
        .find(|(index, character)| matches!(character, '.' | '?' | '!' | '\n') && *index > 0)
        .map_or(text.len(), |(index, character)| index + character.len_utf8());

    &text[..end]
}

fn soft_window_step(run: &Run, soft: &SoftWindow) -> StepPayload {
    let summarized = soft.total - soft.recent.len();
    let mut items: Vec<String> = soft.summary.iter().cloned().collect();
    items.extend(soft.recent.iter().map(preview));

    StepPayload::Memory {
        summary: format!(
            "Memória curta: continuando o run #{} ({} mensagens: {} na janela, {} resumidas)",
            run.previous_run_id.unwrap_or_default(),
            soft.total,
            soft.recent.len(),
            summarized
        ),
        operation: MemoryOperation::SoftWindow,
        items,
    }
}

/// Facts of the automatic recall: the `memory/recall` step recorded before the first model call
/// (a later one came from the `recall_memory` tool and is already in the conversation).
fn recalled_facts(steps: &[RunStep]) -> Vec<String> {
    steps
        .iter()
        .take_while(|step| step.kind != StepKind::LlmCall)
        .find(|step| step.kind == StepKind::Memory && step.payload["operation"] == "recall")
        .and_then(|step| serde_json::from_value(step.payload["items"].clone()).ok())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn conversation(turns: usize) -> Vec<ChatMessage> {
        (0..turns)
            .flat_map(|turn| {
                [
                    ChatMessage::user(format!("Pergunta {turn}. Detalhe que some.")),
                    ChatMessage::assistant(Some(format!("Resposta {turn}! Mais texto.")), Vec::new()),
                ]
            })
            .collect()
    }

    #[test]
    fn a_short_conversation_fits_the_window_without_summary() {
        let soft = window(conversation(2), 6);

        assert_eq!(soft.total, 4);
        assert_eq!(soft.recent.len(), 4);
        assert_eq!(soft.summary, None);
    }

    #[test]
    fn older_messages_become_an_extractive_summary() {
        let soft = window(conversation(4), 4);

        assert_eq!(soft.recent.len(), 4);
        assert_eq!(soft.recent[0].content.as_deref(), Some("Pergunta 2. Detalhe que some."));
        assert_eq!(
            soft.summary.as_deref(),
            Some(
                "Resumo extrativo de 4 mensagem(ns) anteriores:\n- Usuário: Pergunta 0.\n- Agente: Resposta 0!\n- Usuário: Pergunta 1.\n- Agente: Resposta 1!"
            )
        );
    }

    #[test]
    fn no_earlier_conversation_means_an_empty_window() {
        assert_eq!(window(Vec::new(), 6), SoftWindow::default());
    }

    #[test]
    fn first_sentence_stops_at_the_first_terminator() {
        assert_eq!(first_sentence("  Olá. Tudo bem?"), "Olá.");
        assert_eq!(first_sentence("sem ponto"), "sem ponto");
    }
}
