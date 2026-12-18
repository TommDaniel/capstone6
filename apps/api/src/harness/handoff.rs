//! Multi-agent orchestration (ADR 0010): a handoff runs a child run synchronously inside the
//! parent's job (its output becomes the parent's tool result); a chain queues the reviewer after
//! the parent succeeds.

use laravel::model::create;
use serde_json::{Value, json};

use super::Harness;
use super::limits::MAX_HANDOFF_DEPTH;
use super::routing::{AgentOption, RoutingRequest};
use super::steps::{StepPayload, shorten};
use super::tools::ToolError;
use crate::jobs::ExecuteRun;
use crate::models::{Agent, Run, RunStatus, RunTrigger};

impl Harness {
    /// Agents that may receive a handoff from `caller` (any delegable agent but itself).
    pub(crate) async fn delegable_agents(&self, caller: &Agent) -> laravel::Result<Vec<AgentOption>> {
        let agents = Agent::query()
            .filter(Agent::is_delegable.eq(true))
            .filter(Agent::slug.ne(&caller.slug))
            .order_by(Agent::id)
            .get()
            .await?;

        Ok(agents
            .into_iter()
            .map(|agent| AgentOption {
                slug: agent.slug,
                description: agent.description,
            })
            .collect())
    }

    /// `delegate_to_agent`: route (step `routing`), create the child (step `handoff`), run it.
    pub(crate) async fn delegate(
        &self,
        parent: &Run,
        caller: &Agent,
        hint: Option<&str>,
        task: &str,
    ) -> Result<Value, ToolError> {
        let agent = self.choose_agent(parent, caller, hint, task).await?;

        let child = create!(Run {
            agent: &agent,
            parent_run_id: parent.id,
            trigger: RunTrigger::Handoff,
            mode: agent.mode,
            input: task,
        })
        .await?;

        let handoff = handoff_step(&agent.slug, child.id, task, RunTrigger::Handoff);
        self.bus.step(parent.id, handoff).await?;

        let child = Box::pin(self.execute(child.id)).await?;

        child_result(&agent.slug, &child)
    }

    /// Depth guard, then the `AgentRouter` picks among the delegable agents (step `routing`).
    async fn choose_agent(
        &self,
        parent: &Run,
        caller: &Agent,
        hint: Option<&str>,
        task: &str,
    ) -> Result<Agent, ToolError> {
        if handoff_depth(parent).await? >= MAX_HANDOFF_DEPTH {
            return Err(ToolError::new(format!(
                "limite de profundidade de handoff atingido ({MAX_HANDOFF_DEPTH}): resolva sem delegar"
            )));
        }

        let options = self.delegable_agents(caller).await?;
        if options.is_empty() {
            return Err(ToolError::new("nenhum agente delegável disponível"));
        }

        let request = RoutingRequest {
            task,
            hint,
            options: &options,
            caller_slug: &caller.slug,
            caller_model: &caller.model,
        };
        let decision = self.router.route(&request).await?;
        self.bus.step(parent.id, routing_step(&decision, &options)).await?;
        self.add_side_usage(&mut parent.clone(), &decision.usage).await?;

        Ok(Agent::query()
            .filter(Agent::slug.eq(&decision.chosen))
            .first_or_fail()
            .await?)
    }

    /// Creates the chained run (e.g. Maestro → Revisor) before the parent is marked succeeded,
    /// so the `handoff` step lands in the ledger before the SSE stream sees the run finish.
    pub(crate) async fn prepare_chain(&self, run: &Run, agent: &Agent, output: &str) -> laravel::Result<Option<i64>> {
        let Some(slug) = agent.chain_to.as_deref().filter(|_| run.trigger != RunTrigger::Chain) else {
            return Ok(None);
        };

        let Some(reviewer) = Agent::query().filter(Agent::slug.eq(slug)).first().await? else {
            tracing::warn!(slug, "chain target not found");
            return Ok(None);
        };

        let input = format!("Pedido original:\n{}\n\nResposta a revisar:\n{output}", run.input);
        let chained = create!(Run {
            agent: &reviewer,
            parent_run_id: run.id,
            trigger: RunTrigger::Chain,
            mode: reviewer.mode,
            input: &input,
        })
        .await?;

        self.bus
            .step(run.id, handoff_step(slug, chained.id, output, RunTrigger::Chain))
            .await?;

        Ok(Some(chained.id))
    }

    pub(crate) async fn dispatch_chain(&self, chained: Option<i64>) -> laravel::Result<()> {
        if let Some(run_id) = chained {
            ExecuteRun { run_id }.dispatch().await?;
        }

        Ok(())
    }
}

/// How many handoffs led to this run (0 for a run started by a person).
async fn handoff_depth(run: &Run) -> laravel::Result<u32> {
    let mut depth = 0;
    let mut current = run.clone();

    while current.trigger == RunTrigger::Handoff && depth <= MAX_HANDOFF_DEPTH {
        let Some(parent_id) = current.parent_run_id else {
            break;
        };
        depth += 1;
        current = Run::find_or_fail(parent_id).await?;
    }

    Ok(depth)
}

fn child_result(slug: &str, child: &Run) -> Result<Value, ToolError> {
    if child.status == RunStatus::Succeeded {
        return Ok(json!({
            "agent": slug,
            "child_run_id": child.id,
            "status": child.status,
            "output": child.output,
        }));
    }

    let detail = match child.status {
        RunStatus::AwaitingApproval => {
            "aguardando aprovação humana; o resultado não estará disponível neste run".to_owned()
        }
        status => format!(
            "terminou com status {status:?}: {}",
            child.error.clone().unwrap_or_default()
        ),
    };

    Err(ToolError::new(format!("o agente {slug} (run {}) {detail}", child.id)))
}

fn routing_step(decision: &super::routing::RoutingDecision, options: &[AgentOption]) -> StepPayload {
    let how = match decision.confidence {
        Some(confidence) => format!(" (confiança {:.0}%)", confidence * 100.0),
        None => String::new(),
    };

    StepPayload::Routing {
        summary: format!("Roteador {} escolheu {}{how}", decision.router, decision.chosen),
        router: decision.router.to_owned(),
        chosen: decision.chosen.clone(),
        confidence: decision.confidence,
        options: options.iter().map(|option| option.slug.clone()).collect(),
        fallback_reason: decision.fallback_reason.clone(),
        cost_usd: decision.usage.cost_usd,
    }
}

fn handoff_step(to_agent: &str, child_run_id: i64, task: &str, trigger: RunTrigger) -> StepPayload {
    let summary = match trigger {
        RunTrigger::Chain => format!("Cadeia: {to_agent} vai revisar a resposta"),
        _ => format!("Handoff para {to_agent}: {}", shorten(task, 60)),
    };

    StepPayload::Handoff {
        summary,
        to_agent: to_agent.to_owned(),
        child_run_id,
        task: task.to_owned(),
        trigger,
    }
}
