//! The harness: the agent loop and everything around it (ARQUITETURA §2–5).
//!
//! | File | What | Pattern |
//! |---|---|---|
//! | `engine.rs` | start/resume a run, the loop, one tool round | — |
//! | `lifecycle.rs` | status transitions and the endings of a run | State (`RunStatus::can_transition_to`) |
//! | `handoff.rs` | `delegate_to_agent` (child run) and chaining to the reviewer | — |
//! | `conversation.rs` | rebuilds the chat from the ledger (resume after HITL) | — |
//! | `llm/` | `LlmProvider`: OpenRouter or scripted | Strategy + Adapter |
//! | `routing.rs` | `AgentRouter`: JEV, LLM or scripted | Strategy + fallback |
//! | `tools/` | `Tool` + `ToolRegistry` | Command + Registry |
//! | `guardrails.rs` | input/output checks | Chain of Responsibility |
//! | `events.rs` | `EventBus` → ledger writer + log | Observer |
//! | `context.rs` | `ContextBuilder` | Builder |
//! | `recollection.rs` | hard-memory recall + soft memory between runs (`previous_run_id`) | — |

pub mod catalog;
pub mod context;
mod conversation;
mod engine;
pub mod events;
pub mod guardrails;
mod handoff;
mod lifecycle;
pub mod limits;
pub mod llm;
mod recollection;
pub mod routing;
pub mod settings;
pub mod steps;
pub mod tools;

use std::sync::Arc;

pub use conversation::{from_steps as conversation_from_steps, pending_calls};
pub use recollection::{Recollection, SoftWindow, window as soft_window};

use crate::harness::events::EventBus;
use crate::harness::guardrails::GuardrailChain;
use crate::harness::llm::{LlmProvider, OpenRouterProvider, ScriptedProvider};
use crate::harness::routing::{AgentRouter, JevRouter, LlmRouter, ScriptedRouter};
use crate::harness::settings::HarnessSettings;
use crate::knowledge::{self, Embedder};

pub struct Harness {
    pub settings: HarnessSettings,
    provider: Arc<dyn LlmProvider>,
    router: Box<dyn AgentRouter>,
    embedder: Arc<dyn Embedder>,
    bus: EventBus,
    input_guards: GuardrailChain,
    output_guards: GuardrailChain,
}

impl Harness {
    /// Picks the strategies from `LLM_PROVIDER`: `openrouter` → real models + JEV routing,
    /// anything else → the scripted provider and router (tests, keyless demo).
    pub fn new(settings: HarnessSettings) -> Self {
        let (provider, router): (Arc<dyn LlmProvider>, Box<dyn AgentRouter>) = if settings.is_scripted() {
            (Arc::new(ScriptedProvider::new()), Box::new(ScriptedRouter))
        } else {
            let provider: Arc<dyn LlmProvider> = Arc::new(OpenRouterProvider::new(settings.clone()));
            let router = JevRouter::new(settings.clone(), LlmRouter::new(provider.clone()));
            (provider, Box::new(router))
        };

        Self {
            input_guards: GuardrailChain::input(settings.input_max_chars),
            output_guards: GuardrailChain::output(settings.allowed_domains()),
            bus: EventBus::standard(),
            embedder: knowledge::embedder::from_name(&settings.embedder),
            provider,
            router,
            settings,
        }
    }

    pub fn from_config() -> Self {
        Self::new(HarnessSettings::current())
    }

    pub fn provider_name(&self) -> &'static str {
        self.provider.name()
    }
}
