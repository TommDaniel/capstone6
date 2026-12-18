//! The loop (ADR 0003): guardrails → memory (recall + soft window) → context → { LLM → tools } until the model stops asking for
//! tools or a limit is hit → output guardrails → final status. Every step goes to the ledger.

use std::time::Instant;

use laravel::model::{create, update};
use serde_json::{Value, json};

use super::Harness;
use super::context::ContextBuilder;
use super::conversation;
use super::guardrails::{ChainOutcome, GuardrailChain, VerdictKind, redact, redact_value};
use super::limits::Budget;
use super::llm::{ChatMessage, ChatRequest, ChatResponse, ToolCall};
use super::recollection::Recollection;
use super::steps::{StepPayload, shorten};
use super::tools::{REGISTRY, Tool, ToolContext, ToolError, schema, tool_message, truncate_output};
use crate::models::{Agent, Approval, ApprovalStatus, Run, RunMode, RunStatus, RunStep, StepKind};

/// A run in progress: the model's conversation plus the counters the limits look at.
pub(crate) struct Session {
    pub run: Run,
    pub agent: Agent,
    pub messages: Vec<ChatMessage>,
    pub budget: Budget,
    pub tool_calls_done: u32,
}

#[derive(Debug, PartialEq, Eq)]
enum Flow {
    Continue,
    Stop,
}

impl Harness {
    /// Runs a queued run from the start (job `ExecuteRun`). Returns the run as it ended or paused.
    pub async fn execute(&self, run_id: i64) -> laravel::Result<Run> {
        let mut run = Run::find_or_fail(run_id).await?;

        if run.status != RunStatus::Queued || !self.transition(&mut run, RunStatus::Running).await? {
            return Ok(run);
        }

        let Some(mut session) = self.start_session(run).await? else {
            return Run::find_or_fail(run_id).await;
        };

        self.drive(&mut session).await?;

        Ok(session.run)
    }

    /// Input guardrails, then memory (recall + soft window), then the context. `None` means the
    /// input was blocked and the run already ended.
    async fn start_session(&self, mut run: Run) -> laravel::Result<Option<Session>> {
        let agent = Agent::find_or_fail(run.agent_id).await?;

        let Some(input) = self.guard_input(&mut run).await? else {
            return Ok(None);
        };

        let recollection = self.recollect(&run, &agent, &input).await?;
        let session = self
            .session(run, agent, recollection, vec![ChatMessage::user(input)], 0)
            .await?;

        Ok(Some(session))
    }

    /// Continues a run after a human decided on its approval (job `ResumeRun`). The conversation
    /// is rebuilt from the ledger; nothing was kept in memory while the run waited.
    pub async fn resume(&self, run_id: i64, approval_id: i64) -> laravel::Result<Run> {
        let mut run = Run::find_or_fail(run_id).await?;
        let approval = Approval::find_or_fail(approval_id).await?;

        if !is_resumable(&run, &approval) || !self.transition(&mut run, RunStatus::Running).await? {
            return Ok(run);
        }

        self.bus.step(run.id, approval_step(&approval)).await?;
        let mut session = self.rebuild_session(run).await?;

        self.continue_after_decision(&mut session, &approval).await?;

        Ok(session.run)
    }

    /// The decided call gets its result (executed or denied); the rest of that turn's calls run
    /// normally (one could pause again); then the loop goes on.
    async fn continue_after_decision(&self, session: &mut Session, approval: &Approval) -> laravel::Result<()> {
        let pending = conversation::pending_calls(&session.messages);
        let (decided, rest): (Vec<ToolCall>, Vec<ToolCall>) =
            pending.into_iter().partition(|call| call.id == approval.tool_call_id);

        for call in &decided {
            self.apply_decision(session, approval, call).await?;
        }

        if self.tool_round(session, &rest).await? == Flow::Continue {
            self.drive(session).await?;
        }

        Ok(())
    }

    /// The session of a paused run, from the ledger alone.
    async fn rebuild_session(&self, run: Run) -> laravel::Result<Session> {
        let steps = run.steps().order_by(RunStep::seq).get().await?;
        let tool_results = steps.iter().filter(|step| step.kind == StepKind::ToolResult).count() as u32;
        let agent = Agent::find_or_fail(run.agent_id).await?;
        let recollection = self.recollect_from_ledger(&run, &steps).await?;

        self.session(run, agent, recollection, conversation::from_steps(&steps), tool_results)
            .await
    }

    async fn session(
        &self,
        run: Run,
        agent: Agent,
        recollection: Recollection,
        own: Vec<ChatMessage>,
        tool_calls_done: u32,
    ) -> laravel::Result<Session> {
        let team = if agent.tools.iter().any(|tool| tool == "delegate_to_agent") {
            self.delegable_agents(&agent).await?
        } else {
            Vec::new()
        };

        let mut history = recollection.earlier;
        history.extend(own);

        let messages = ContextBuilder::new(&agent.instructions)
            .team(team)
            .facts(recollection.facts)
            .summary(recollection.summary)
            .history(history)
            .build();

        Ok(Session {
            budget: Budget::new(&self.settings, run.mode, agent.max_iterations),
            run,
            agent,
            messages,
            tool_calls_done,
        })
    }

    /// Input guardrails. Returns the (masked) text for the model, or `None` when blocked.
    async fn guard_input(&self, run: &mut Run) -> laravel::Result<Option<String>> {
        let outcome = self.input_guards.run(&run.input);
        let stored = if outcome.is_blocked() {
            redact(&run.input)
        } else {
            outcome.text.clone()
        };

        if stored != run.input {
            update!(run { input: stored.clone() }).await?;
        }

        let input_step = StepPayload::Input {
            summary: format!("Pedido recebido: {}", shorten(&stored, 80)),
            text: stored.clone(),
            mode: run.mode,
            trigger: run.trigger,
        };
        self.bus.step(run.id, input_step).await?;
        self.record_guardrails(run.id, &self.input_guards, &outcome).await?;

        if let Some(reason) = outcome.blocked {
            self.block(run, reason).await?;
            return Ok(None);
        }

        Ok(Some(stored))
    }

    async fn record_guardrails(
        &self,
        run_id: i64,
        chain: &GuardrailChain,
        outcome: &ChainOutcome,
    ) -> laravel::Result<()> {
        for payload in guardrail_steps(chain, outcome) {
            self.bus.step(run_id, payload).await?;
        }

        Ok(())
    }

    async fn drive(&self, session: &mut Session) -> laravel::Result<()> {
        loop {
            if self.is_cancelled(&session.run).await? {
                return Ok(());
            }

            let done = (session.run.iterations as u32, session.run.tokens_out as u32);
            if let Some(hit) = session.budget.before_llm_call(done.0, done.1) {
                let message = session.budget.describe(hit);
                return self.stop_at_limit(&mut session.run, hit, message).await;
            }

            let Some(response) = self.call_llm(session).await? else {
                return Ok(());
            };

            if !response.wants_tools() {
                return self.succeed(session, response.content.unwrap_or_default()).await;
            }

            if self.tool_round(session, &response.tool_calls).await? == Flow::Stop {
                return Ok(());
            }
        }
    }

    /// One model call: records it, adds its usage and checks how it finished.
    /// `None` means the run already ended (provider error, bad finish, token limit).
    async fn call_llm(&self, session: &mut Session) -> laravel::Result<Option<ChatResponse>> {
        let request = self.chat_request(session);
        let started = Instant::now();

        let response = match self.provider.complete(&request).await {
            Ok(response) => response,
            Err(error) => {
                self.fail(&mut session.run, error.to_string()).await?;
                return Ok(None);
            }
        };

        self.add_usage(&mut session.run, &response.usage).await?;
        let payload = llm_step(session, &request, &response);
        self.bus
            .step_timed(session.run.id, payload, elapsed_ms(started))
            .await?;
        session.messages.push(ChatMessage::assistant(
            response.content.clone(),
            response.tool_calls.clone(),
        ));

        if let Some(problem) = finish_problem(&response) {
            self.fail(&mut session.run, problem).await?;
            return Ok(None);
        }

        if let Some(hit) = session.budget.after_llm_call(session.run.tokens_out as u32) {
            let message = session.budget.describe(hit);
            self.stop_at_limit(&mut session.run, hit, message).await?;
            return Ok(None);
        }

        Ok(Some(response))
    }

    fn chat_request(&self, session: &Session) -> ChatRequest {
        let is_final_single_shot = session.run.mode == RunMode::SingleShot && session.run.iterations >= 1;

        ChatRequest {
            model: session.agent.model.clone(),
            effort: Some(session.agent.effort),
            provider_prefs: session.agent.provider_prefs.clone(),
            messages: session.messages.clone(),
            tools: REGISTRY.specs_for(&session.agent.tools),
            allow_tools: !is_final_single_shot,
            max_tokens: Some(self.settings.max_tokens_out),
            agent_slug: session.agent.slug.clone(),
        }
    }

    /// Every tool call of one model turn gets a result before the next call (parallel tool calls).
    async fn tool_round(&self, session: &mut Session, calls: &[ToolCall]) -> laravel::Result<Flow> {
        for call in calls {
            if self.handle_call(session, call).await? == Flow::Stop {
                return Ok(Flow::Stop);
            }
        }

        Ok(Flow::Continue)
    }

    async fn handle_call(&self, session: &mut Session, call: &ToolCall) -> laravel::Result<Flow> {
        let tool = REGISTRY.get(&call.name);
        let is_sensitive = tool.is_some_and(|tool| tool.is_sensitive());
        self.bus
            .step(session.run.id, tool_call_step(call, is_sensitive))
            .await?;

        if let Some(hit) = session.budget.before_tool_call(session.tool_calls_done) {
            let message = session.budget.describe(hit);
            self.stop_at_limit(&mut session.run, hit, message).await?;
            return Ok(Flow::Stop);
        }

        match check_call(&session.agent, tool, call) {
            Err(error) => self.record_result(session, call, Err(error), None).await?,
            Ok(tool) if tool.is_sensitive() => {
                self.pause_for_approval(session, call).await?;
                return Ok(Flow::Stop);
            }
            Ok(tool) => self.run_tool(session, tool, call).await?,
        }

        Ok(Flow::Continue)
    }

    async fn run_tool(&self, session: &mut Session, tool: &dyn Tool, call: &ToolCall) -> laravel::Result<()> {
        session.tool_calls_done += 1;
        let started = Instant::now();

        let result = {
            let context = ToolContext {
                run: &session.run,
                agent: &session.agent,
                settings: &self.settings,
                harness: self,
            };
            tool.execute(&call.arguments, &context).await
        };

        self.record_result(session, call, result, elapsed_ms(started)).await
    }

    async fn record_result(
        &self,
        session: &mut Session,
        call: &ToolCall,
        result: Result<Value, ToolError>,
        duration_ms: Option<i32>,
    ) -> laravel::Result<()> {
        let (ok, output) = match result {
            Ok(output) => (true, output),
            Err(error) => (false, json!({ "error": error.message })),
        };
        let (output, truncated) = truncate_output(output, self.settings.tool_output_max_chars);

        session
            .messages
            .push(ChatMessage::tool(&call.id, tool_message(ok, &output)));

        // The model got the output as is; the ledger keeps it redacted (a ticket body, a page...).
        let output = redact_value(&output);
        let payload = StepPayload::ToolResult {
            summary: result_summary(&call.name, ok, &output, truncated),
            tool_call_id: call.id.clone(),
            tool: call.name.clone(),
            ok,
            output,
            truncated,
        };

        self.bus.step_timed(session.run.id, payload, duration_ms).await
    }

    /// HITL: record what the agent wants to do, park the run and end the job (ADR 0010).
    async fn pause_for_approval(&self, session: &mut Session, call: &ToolCall) -> laravel::Result<()> {
        let approval = create!(Approval {
            run_id: session.run.id,
            tool_call_id: &call.id,
            tool_name: &call.name,
            arguments: call.arguments.clone(),
        })
        .await?;

        self.bus.step(session.run.id, approval_step(&approval)).await?;
        self.transition(&mut session.run, RunStatus::AwaitingApproval).await?;

        Ok(())
    }

    async fn apply_decision(&self, session: &mut Session, approval: &Approval, call: &ToolCall) -> laravel::Result<()> {
        if approval.status == ApprovalStatus::Denied {
            let reason = approval.reason.clone().unwrap_or_else(|| "sem motivo informado".into());
            let denied = Err(ToolError::new(format!("negado pelo humano: {reason}")));
            return self.record_result(session, call, denied, None).await;
        }

        // The ledger only keeps redacted arguments; the approval row keeps what the model really
        // asked for, so the approved call runs with the original arguments.
        let original = ToolCall {
            arguments: approval.arguments.clone(),
            ..call.clone()
        };

        match check_call(&session.agent, REGISTRY.get(&original.name), &original) {
            Ok(tool) => self.run_tool(session, tool, &original).await,
            Err(error) => self.record_result(session, &original, Err(error), None).await,
        }
    }

    async fn succeed(&self, session: &mut Session, text: String) -> laravel::Result<()> {
        if text.trim().is_empty() {
            let message = "o modelo terminou sem resposta final (nenhum texto na última chamada)".to_owned();
            return self.fail(&mut session.run, message).await;
        }

        let outcome = self.output_guards.run(&text);
        self.record_guardrails(session.run.id, &self.output_guards, &outcome)
            .await?;

        if let Some(reason) = outcome.blocked {
            return self.block(&mut session.run, reason).await;
        }

        let output = StepPayload::Output {
            summary: format!("Resposta final: {}", shorten(&outcome.text, 80)),
            text: outcome.text.clone(),
        };
        self.bus.step(session.run.id, output).await?;

        let chained = self.prepare_chain(&session.run, &session.agent, &outcome.text).await?;
        let run = &mut session.run;
        update!(run {
            output: Some(outcome.text)
        })
        .await?;

        if self.transition(run, RunStatus::Succeeded).await? {
            self.dispatch_chain(chained).await?;
        }

        Ok(())
    }
}

/// Only a paused run whose own approval was decided may resume (a repeated job is a no-op).
fn is_resumable(run: &Run, approval: &Approval) -> bool {
    run.status == RunStatus::AwaitingApproval && approval.run_id == run.id && approval.status != ApprovalStatus::Pending
}

/// Unknown, not granted or invalid arguments become an error result the model can react to.
fn check_call<'a>(agent: &Agent, tool: Option<&'a dyn Tool>, call: &ToolCall) -> Result<&'a dyn Tool, ToolError> {
    let tool = tool.ok_or_else(|| ToolError::new(format!("tool desconhecida: {}", call.name)))?;

    if !agent.tools.iter().any(|granted| granted == tool.name()) {
        return Err(ToolError::new(format!(
            "o agente {} não tem permissão para usar {}",
            agent.slug, call.name
        )));
    }

    schema::validate(&tool.input_schema(), &call.arguments)
        .map_err(|errors| ToolError::new(format!("argumentos inválidos: {}", errors.join("; "))))?;

    Ok(tool)
}

fn finish_problem(response: &ChatResponse) -> Option<String> {
    match response.finish_reason.as_str() {
        "content_filter" => Some("a resposta foi barrada pelo filtro de conteúdo do provedor".into()),
        "error" => Some("o provedor do modelo devolveu erro durante a geração".into()),
        "length" if response.wants_tools() => Some("resposta cortada por tamanho no meio de uma tool call".into()),
        _ => None,
    }
}

fn guardrail_steps(chain: &GuardrailChain, outcome: &ChainOutcome) -> Vec<StepPayload> {
    let stage_label = match chain.stage {
        super::guardrails::Stage::Input => "entrada",
        super::guardrails::Stage::Output => "saída",
    };

    if outcome.findings.is_empty() {
        return vec![StepPayload::Guardrail {
            summary: format!("Guardrails de {stage_label}: tudo certo"),
            stage: chain.stage,
            guardrail: outcome.checked.join(","),
            verdict: VerdictKind::Pass,
            reason: None,
        }];
    }

    outcome
        .findings
        .iter()
        .map(|finding| StepPayload::Guardrail {
            summary: format!(
                "Guardrail {} ({stage_label}): {}",
                finding.guardrail,
                if finding.verdict == VerdictKind::Block {
                    "bloqueou"
                } else {
                    "mascarou"
                }
            ),
            stage: chain.stage,
            guardrail: finding.guardrail.to_owned(),
            verdict: finding.verdict,
            reason: finding.reason.clone(),
        })
        .collect()
}

/// The model's raw text may carry PII or secrets; the ledger (and the panel) only get it redacted.
fn llm_step(session: &Session, request: &ChatRequest, response: &ChatResponse) -> StepPayload {
    let iteration = session.run.iterations;
    let content = response.content.as_deref().map(redact);
    let summary = if response.wants_tools() {
        let names: Vec<&str> = response.tool_calls.iter().map(|call| call.name.as_str()).collect();
        format!("LLM (iteração {iteration}) pediu: {}", names.join(", "))
    } else {
        format!(
            "LLM (iteração {iteration}) respondeu: {}",
            shorten(&content.clone().unwrap_or_default(), 70)
        )
    };

    StepPayload::LlmCall {
        summary,
        iteration,
        model: response.model.clone(),
        provider: response.provider.clone(),
        effort: request.effort,
        finish_reason: response.finish_reason.clone(),
        content,
        tool_calls: redacted_calls(&response.tool_calls),
        tokens_in: response.usage.tokens_in,
        tokens_out: response.usage.tokens_out,
        cost_usd: response.usage.cost_usd,
    }
}

/// Tool arguments may carry PII or secrets the model copied from the conversation: the ledger (and
/// the panel) only get them redacted. Execution uses the in-memory originals (or, after a pause, the
/// arguments kept in the `approvals` row).
fn redacted_calls(calls: &[ToolCall]) -> Vec<ToolCall> {
    calls
        .iter()
        .map(|call| ToolCall {
            arguments: redact_value(&call.arguments),
            ..call.clone()
        })
        .collect()
}

fn tool_call_step(call: &ToolCall, is_sensitive: bool) -> StepPayload {
    let summary = if is_sensitive {
        format!("Chamando {} (sensível: precisa de aprovação)", call.name)
    } else {
        format!("Chamando {}", call.name)
    };

    StepPayload::ToolCall {
        summary,
        tool_call_id: call.id.clone(),
        tool: call.name.clone(),
        arguments: redact_value(&call.arguments),
        is_sensitive,
    }
}

fn result_summary(tool: &str, ok: bool, output: &Value, truncated: bool) -> String {
    if !ok {
        let message = output["error"].as_str().unwrap_or("erro");
        return format!("{tool} falhou: {}", shorten(message, 80));
    }

    let suffix = if truncated { " (truncado)" } else { "" };

    format!("{tool} ok{suffix}: {}", shorten(&output.to_string(), 70))
}

fn approval_step(approval: &Approval) -> StepPayload {
    let (decision, summary) = match approval.status {
        ApprovalStatus::Pending => (
            "requested",
            format!("Aguardando aprovação humana para {}", approval.tool_name),
        ),
        ApprovalStatus::Approved => ("approved", format!("Humano aprovou {}", approval.tool_name)),
        ApprovalStatus::Denied => ("denied", format!("Humano negou {}", approval.tool_name)),
    };

    StepPayload::Approval {
        summary,
        approval_id: approval.id,
        tool: approval.tool_name.clone(),
        decision: decision.to_owned(),
        reason: approval.reason.clone(),
    }
}

fn elapsed_ms(started: Instant) -> Option<i32> {
    i32::try_from(started.elapsed().as_millis()).ok()
}
