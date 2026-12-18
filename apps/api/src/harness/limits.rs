//! Hard limits per run (ADR 0005). Hitting one ends the run as `limit_reached` and records which.

use std::time::{Duration, Instant};

use crate::harness::settings::HarnessSettings;
use crate::models::{MAX_ITERATIONS_CEILING, RunMode};

/// Maximum depth of a handoff chain: Maestro (0) → specialist (1) → specialist (2).
pub const MAX_HANDOFF_DEPTH: u32 = 2;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LimitHit {
    Iterations,
    Tokens,
    Time,
    ToolCalls,
}

impl LimitHit {
    pub fn as_str(self) -> &'static str {
        match self {
            LimitHit::Iterations => "iterations",
            LimitHit::Tokens => "tokens",
            LimitHit::Time => "time",
            LimitHit::ToolCalls => "tool_calls",
        }
    }
}

#[derive(Clone, Debug)]
pub struct Budget {
    pub max_llm_calls: u32,
    pub max_tokens_out: u32,
    pub max_tool_calls: u32,
    deadline: Instant,
    pub max_seconds: u64,
}

impl Budget {
    /// `single_shot` = at most 2 LLM calls; `loop` = the agent's `max_iterations`, never above 12.
    /// The clock covers this execution only: time waiting for a human does not count.
    pub fn new(settings: &HarnessSettings, mode: RunMode, max_iterations: i32) -> Self {
        let max_llm_calls = match mode {
            RunMode::SingleShot => 2,
            RunMode::Loop => (max_iterations.max(1) as u32).min(MAX_ITERATIONS_CEILING),
        };

        Self {
            max_llm_calls,
            max_tokens_out: settings.max_tokens_out,
            max_tool_calls: settings.max_tool_calls,
            deadline: Instant::now() + Duration::from_secs(settings.max_seconds),
            max_seconds: settings.max_seconds,
        }
    }

    /// Checked before every LLM call.
    pub fn before_llm_call(&self, llm_calls_done: u32, tokens_out: u32) -> Option<LimitHit> {
        if llm_calls_done >= self.max_llm_calls {
            return Some(LimitHit::Iterations);
        }

        self.after_llm_call(tokens_out).or_else(|| self.time_left())
    }

    pub fn after_llm_call(&self, tokens_out: u32) -> Option<LimitHit> {
        (tokens_out > self.max_tokens_out).then_some(LimitHit::Tokens)
    }

    /// Checked before every tool execution.
    pub fn before_tool_call(&self, tool_calls_done: u32) -> Option<LimitHit> {
        if tool_calls_done >= self.max_tool_calls {
            return Some(LimitHit::ToolCalls);
        }

        self.time_left()
    }

    fn time_left(&self) -> Option<LimitHit> {
        (Instant::now() >= self.deadline).then_some(LimitHit::Time)
    }

    pub fn describe(&self, hit: LimitHit) -> String {
        match hit {
            LimitHit::Iterations => format!("teto de {} chamadas ao LLM atingido", self.max_llm_calls),
            LimitHit::Tokens => format!("teto de {} tokens de saída atingido", self.max_tokens_out),
            LimitHit::Time => format!("teto de {} segundos de execução atingido", self.max_seconds),
            LimitHit::ToolCalls => format!("teto de {} tool calls atingido", self.max_tool_calls),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings(max_seconds: u64) -> HarnessSettings {
        HarnessSettings {
            llm_provider: "scripted".into(),
            openrouter_api_key: None,
            openrouter_base_url: String::new(),
            openrouter_app_title: String::new(),
            jev_model: String::new(),
            jev_min_confidence: 0.5,
            github_token: None,
            fetch_url_allowlist: Vec::new(),
            max_tokens_out: 100,
            max_seconds,
            max_tool_calls: 3,
            tool_output_max_chars: 100,
            input_max_chars: 100,
            embedder: "hashing".into(),
            soft_memory_window: 6,
        }
    }

    #[test]
    fn single_shot_allows_two_llm_calls() {
        let budget = Budget::new(&settings(60), RunMode::SingleShot, 9);

        assert_eq!(budget.before_llm_call(1, 0), None);
        assert_eq!(budget.before_llm_call(2, 0), Some(LimitHit::Iterations));
    }

    #[test]
    fn loop_mode_is_capped_at_twelve() {
        assert_eq!(Budget::new(&settings(60), RunMode::Loop, 50).max_llm_calls, 12);
        assert_eq!(Budget::new(&settings(60), RunMode::Loop, 0).max_llm_calls, 1);
        assert_eq!(Budget::new(&settings(60), RunMode::Loop, 8).max_llm_calls, 8);
    }

    #[test]
    fn tokens_tool_calls_and_time_are_enforced() {
        let budget = Budget::new(&settings(60), RunMode::Loop, 8);

        assert_eq!(budget.before_llm_call(1, 101), Some(LimitHit::Tokens));
        assert_eq!(budget.before_tool_call(3), Some(LimitHit::ToolCalls));
        assert_eq!(budget.before_tool_call(2), None);
        assert_eq!(
            Budget::new(&settings(0), RunMode::Loop, 8).before_tool_call(0),
            Some(LimitHit::Time)
        );
    }
}
