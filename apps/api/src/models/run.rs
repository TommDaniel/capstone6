use laravel::model::{BelongsTo, HasMany, model};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Agent, RunMode, RunStep};

#[model]
pub struct Run {
    pub id: i64,
    pub agent_id: i64,
    pub parent_run_id: Option<i64>,
    /// The earlier run whose conversation this one continues (soft memory, same agent).
    pub previous_run_id: Option<i64>,
    #[default]
    pub trigger: RunTrigger,
    pub mode: RunMode,
    #[default]
    pub status: RunStatus,
    pub input: String,
    pub output: Option<String>,
    pub error: Option<String>,
    pub limit_hit: Option<String>,
    #[default]
    pub iterations: i32,
    #[default]
    pub tokens_in: i32,
    #[default]
    pub tokens_out: i32,
    #[default]
    pub cost_usd: Decimal,
    pub started_at: Option<Timestamp>,
    pub finished_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub agent: BelongsTo<Agent>,
    #[has_many]
    pub steps: HasMany<RunStep>,
    #[has_many(foreign_key = "parent_run_id")]
    pub children: HasMany<Run>,
}

/// Lifecycle of a Run (State pattern): every allowed move lives in `can_transition_to`...
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum RunStatus {
    #[default]
    Queued,
    Running,
    AwaitingApproval,
    Succeeded,
    Failed,
    Blocked,
    LimitReached,
    Cancelled,
}

impl RunStatus {
    pub const ALL: [RunStatus; 8] = [
        RunStatus::Queued,
        RunStatus::Running,
        RunStatus::AwaitingApproval,
        RunStatus::Succeeded,
        RunStatus::Failed,
        RunStatus::Blocked,
        RunStatus::LimitReached,
        RunStatus::Cancelled,
    ];

    pub fn can_transition_to(self, next: RunStatus) -> bool {
        use RunStatus::*;

        match self {
            Queued => matches!(next, Running | Cancelled),
            Running => matches!(
                next,
                Succeeded | Failed | Blocked | LimitReached | AwaitingApproval | Cancelled
            ),
            AwaitingApproval => matches!(next, Running | Cancelled),
            Succeeded | Failed | Blocked | LimitReached | Cancelled => false,
        }
    }

    pub fn is_terminal(self) -> bool {
        !matches!(
            self,
            RunStatus::Queued | RunStatus::Running | RunStatus::AwaitingApproval
        )
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum RunTrigger {
    #[default]
    Manual,
    Handoff,
    Chain,
}

#[cfg(test)]
mod tests {
    use super::RunStatus::{self, *};

    fn allowed_from(status: RunStatus) -> Vec<RunStatus> {
        RunStatus::ALL
            .into_iter()
            .filter(|next| status.can_transition_to(*next))
            .collect()
    }

    #[test]
    fn a_queued_run_can_only_start_or_be_cancelled() {
        assert_eq!(allowed_from(Queued), vec![Running, Cancelled]);
    }

    #[test]
    fn a_running_run_can_finish_pause_or_be_cancelled() {
        assert_eq!(
            allowed_from(Running),
            vec![AwaitingApproval, Succeeded, Failed, Blocked, LimitReached, Cancelled]
        );
    }

    #[test]
    fn a_run_awaiting_approval_resumes_or_is_cancelled() {
        assert_eq!(allowed_from(AwaitingApproval), vec![Running, Cancelled]);
    }

    #[test]
    fn terminal_statuses_never_transition() {
        for status in [Succeeded, Failed, Blocked, LimitReached, Cancelled] {
            assert!(status.is_terminal(), "{status:?} should be terminal");
            assert!(allowed_from(status).is_empty(), "{status:?} moved on");
        }
    }

    #[test]
    fn no_status_transitions_to_itself() {
        for status in RunStatus::ALL {
            assert!(!status.can_transition_to(status), "{status:?} -> itself");
        }
    }

    #[test]
    fn a_run_cannot_skip_running() {
        assert!(!Queued.can_transition_to(Succeeded));
        assert!(!Queued.can_transition_to(AwaitingApproval));
        assert!(!AwaitingApproval.can_transition_to(Succeeded));
    }

    #[test]
    fn active_statuses_are_not_terminal() {
        for status in [Queued, Running, AwaitingApproval] {
            assert!(!status.is_terminal());
        }
    }
}
