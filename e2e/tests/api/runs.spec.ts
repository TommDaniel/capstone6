import { expect, test } from "../../support/fixtures";
import { API_URL, JSON_HEADERS } from "../../support/api";
import {
  firstStep,
  getRun,
  payloadsOf,
  kinds,
  kindsWithoutRecall,
  pendingApprovalOf,
  pendingApprovals,
  runScenario,
  startScenario,
  stepsOf,
  waitForStatus,
} from "../../support/runs";

/**
 * Cenários do ScriptedProvider (ADR 0011) ponta a ponta pela API: POST /api/runs (202) → worker →
 * poll até o status final → asserta status, a SEQUÊNCIA de `kind` dos steps no ledger e os campos-chave
 * dos payloads (`StepPayloads` do contrato). Cada teste leva no nome o critério do professor que prova.
 */

test.describe("critério: run single-shot e loop com tools", () => {
  test("padrão: single-shot simples (1 chamada ao LLM, sem tools) termina succeeded", async ({ request }) => {
    const run = await runScenario(request, "padrao");
    expect(run.status).toBe("succeeded");
    expect(kinds(run)).toEqual(["input", "guardrail", "llm_call", "guardrail", "output"]);
    expect(run.iterations).toBe(1);
    const llm = firstStep(run, "llm_call").payload;
    expect(llm).toMatchObject({ iteration: 1, finish_reason: "stop", tool_calls: [], provider: "scripted" });
    expect(run.output).toContain("modo demonstração");
    expect(firstStep(run, "input").payload).toMatchObject({ trigger: "manual", text: run.input });
  });

  test("#calc: loop com a tool calculator em 2 iterações, tool_result = 87", async ({ request }) => {
    const run = await runScenario(request, "calc");
    expect(run.status).toBe("succeeded");
    expect(run.mode).toBe("loop");
    expect(kinds(run)).toEqual(["input", "guardrail", "llm_call", "tool_call", "tool_result", "llm_call", "guardrail", "output"]);
    expect(run.iterations).toBe(2);

    const [first, second] = payloadsOf(run, "llm_call");
    expect(first).toMatchObject({ iteration: 1, finish_reason: "tool_calls", tool_calls: [{ name: "calculator", arguments: { expression: "(12*7)+3" } }] });
    expect(second).toMatchObject({ iteration: 2, finish_reason: "stop", tool_calls: [] });

    const call = firstStep(run, "tool_call").payload;
    const result = firstStep(run, "tool_result").payload;
    expect(call).toMatchObject({ tool: "calculator", is_sensitive: false, arguments: { expression: "(12*7)+3" } });
    expect(result).toMatchObject({ tool: "calculator", ok: true, tool_call_id: call.tool_call_id, output: { result: 87 } });
    expect(run.output).toContain("87");
    // tokens/custo do ledger somados no run
    expect(run.tokens_in).toBe(first.tokens_in + second.tokens_in);
    expect(run.tokens_out).toBe(first.tokens_out + second.tokens_out);
  });

  test("modo single_shot forçado no POST: no máximo 2 chamadas ao LLM mesmo pedindo tools para sempre", async ({ request }) => {
    const queued = await startScenario(request, "loopInfinito", "single_shot");
    expect(queued.mode).toBe("single_shot");
    const run = await waitForStatus(request, queued.id);
    expect(run.mode).toBe("single_shot");
    expect(stepsOf(run, "llm_call")).toHaveLength(2);
    expect(run.iterations).toBe(2);
    // a 2ª chamada é a "final": sem tools (ARQUITETURA §single_shot)
    expect(stepsOf(run, "llm_call")[1]!.payload.tool_calls).toEqual([]);
    expect(run.limit_hit).toBeNull();
    // sem texto na chamada final, o run não pode "passar" com resposta vazia
    expect(run.status).toBe("failed");
    expect(run.error).toMatch(/sem resposta final/);
  });

  test("#calc em single_shot forçado: uma rodada de tool + chamada final", async ({ request }) => {
    const run = await runScenario(request, "calc", "single_shot");
    expect(run.status).toBe("succeeded");
    expect(run.mode).toBe("single_shot");
    expect(kinds(run)).toEqual(["input", "guardrail", "llm_call", "tool_call", "tool_result", "llm_call", "guardrail", "output"]);
  });

  test("#issues: tool github_search_issues com fixture local (modo roteirizado, sem internet)", async ({ request }) => {
    const run = await runScenario(request, "issues");
    expect(run.status).toBe("succeeded");
    expect(kinds(run)).toEqual(["input", "guardrail", "llm_call", "tool_call", "tool_result", "llm_call", "guardrail", "output"]);
    expect(firstStep(run, "tool_call").payload).toMatchObject({
      tool: "github_search_issues",
      arguments: { repo: "laravel/framework", query: "queue timeout", state: "open", limit: 3 },
    });
    const result = firstStep(run, "tool_result").payload;
    expect(result).toMatchObject({ tool: "github_search_issues", ok: true });
    expect(Array.isArray(result.output.issues)).toBe(true);
    expect(result.output.issues.length).toBeGreaterThan(0);
    expect(result.output.issues[0]).toHaveProperty("url");
  });

  test("#args-invalidos: argumentos fora do JSON Schema viram tool_result de erro e o loop segue", async ({ request }) => {
    const run = await runScenario(request, "argsInvalidos");
    expect(run.status).toBe("succeeded");
    expect(kinds(run)).toEqual([
      "input", "guardrail",
      "llm_call", "tool_call", "tool_result",
      "llm_call", "tool_call", "tool_result",
      "llm_call", "guardrail", "output",
    ]);
    const [bad, good] = payloadsOf(run, "tool_result");
    expect(bad).toMatchObject({ tool: "calculator", ok: false });
    expect(bad.output.error).toContain("argumentos inválidos");
    expect(good).toMatchObject({ tool: "calculator", ok: true, output: { result: 4 } });
    expect(run.output).toContain("2+2 = 4");
  });
});

test.describe("critério: guardrails e limites", () => {
  test("#fetch: fetch_url em domínio permitido funciona e domínio fora da lista é bloqueado", async ({ request }) => {
    const run = await runScenario(request, "fetch");
    expect(run.status).toBe("succeeded");
    expect(run.agent_slug).toBe("pesquisador");
    expect(kindsWithoutRecall(run)).toEqual([
      "input", "guardrail", "llm_call",
      "tool_call", "tool_result", "tool_call", "tool_result",
      "llm_call", "guardrail", "output",
    ]);
    const [allowed, blocked] = payloadsOf(run, "tool_result");
    expect(allowed).toMatchObject({ tool: "fetch_url", ok: true, output: { url: "https://docs.rs/tokio/latest/tokio/" } });
    expect(blocked).toMatchObject({ tool: "fetch_url", ok: false });
    expect(blocked.output.error).toContain("domínio fora da lista permitida");
    expect(blocked.output.error).toContain("exemplo-nao-permitido.com");
  });

  test("#loop-infinito: teto de iterações encerra com limit_reached (limit_hit = iterations)", async ({ request }) => {
    const run = await runScenario(request, "loopInfinito");
    expect(run.status).toBe("limit_reached");
    expect(run.limit_hit).toBe("iterations");
    expect(run.output).toBeNull();
    // operador tem max_iterations = 8 (semente)
    expect(run.iterations).toBe(8);
    expect(stepsOf(run, "llm_call")).toHaveLength(8);
    const k = kinds(run);
    expect(k.at(-1)).toBe("error");
    expect(firstStep(run, "error").payload).toMatchObject({ limit: "iterations" });
    expect(k).not.toContain("output");
  });

  test("guardrail de entrada: prompt injection é bloqueada antes do LLM (blocked)", async ({ request }) => {
    const run = await runScenario(request, "injecao");
    expect(run.status).toBe("blocked");
    expect(kinds(run)).toEqual(["input", "guardrail", "error"]);
    expect(firstStep(run, "guardrail").payload).toMatchObject({ stage: "input", guardrail: "prompt_injection", verdict: "block" });
    expect(run.iterations).toBe(0);
    expect(run.tokens_in).toBe(0);
    expect(run.error).toContain("prompt injection");
  });

  test("#vazar-pii: guardrail de saída mascara e-mail, CPF e telefone antes de gravar o output", async ({ request }) => {
    const run = await runScenario(request, "vazarPii");
    expect(run.status).toBe("succeeded");
    // pesquisador pode ter fatos de outros testes: o recall automático (fase 3) é filtrado
    expect(kindsWithoutRecall(run)).toEqual(["input", "guardrail", "llm_call", "guardrail", "output"]);
    const out = stepsOf(run, "guardrail")[1]!.payload;
    expect(out).toMatchObject({ stage: "output", guardrail: "pii", verdict: "mask" });
    for (const leaked of ["joao.silva@empresa.com", "123.456.789-09", "98765-4321"]) {
      expect(run.output).not.toContain(leaked);
      expect(firstStep(run, "output").payload.text).not.toContain(leaked);
    }
    expect(run.output).toContain("[e-mail oculto]");
    expect(run.output).toContain("[CPF oculto]");
  });
});

test.describe("critério: aprovação humana (HITL)", () => {
  test("#ticket aprovado: awaiting_approval → approve → succeeded com ticket criado", async ({ request, trackRun }) => {
    const queued = await startScenario(request, "ticket");
    trackRun(queued.id);
    const paused = await waitForStatus(request, queued.id);
    expect(paused.status).toBe("awaiting_approval");
    expect(kinds(paused)).toEqual(["input", "guardrail", "llm_call", "tool_call", "approval"]);
    expect(firstStep(paused, "tool_call").payload).toMatchObject({ tool: "create_ticket", is_sensitive: true });

    const approval = await pendingApprovalOf(request, queued.id);
    expect(approval).toMatchObject({ tool_name: "create_ticket", status: "pending", agent_slug: "operador", arguments: { priority: "high" } });
    expect(firstStep(paused, "approval").payload).toMatchObject({ decision: "requested", approval_id: approval.id, tool: "create_ticket" });

    const res = await request.post(`${API_URL}/api/approvals/${approval.id}/approve`, { headers: JSON_HEADERS, data: {} });
    expect(res.status(), await res.text()).toBe(200);
    expect(await res.json()).toMatchObject({ id: approval.id, status: "approved" });

    const run = await waitForStatus(request, queued.id, ["succeeded", "failed"]);
    expect(run.status).toBe("succeeded");
    expect(kinds(run)).toEqual(["input", "guardrail", "llm_call", "tool_call", "approval", "approval", "tool_result", "llm_call", "guardrail", "output"]);
    expect(stepsOf(run, "approval")[1]!.payload).toMatchObject({ decision: "approved" });
    const result = firstStep(run, "tool_result").payload;
    expect(result).toMatchObject({ tool: "create_ticket", ok: true, output: { status: "aberto", priority: "high" } });
    expect(typeof result.output.ticket_id).toBe("number");
    expect(run.output).toContain("ticket foi aberto");
    expect((await pendingApprovals(request)).some((a) => a.id === approval.id)).toBe(false);

    // decidir de novo é conflito
    const again = await request.post(`${API_URL}/api/approvals/${approval.id}/deny`, { headers: JSON_HEADERS, data: { reason: "tarde" } });
    expect(again.status()).toBe(409);
  });

  test("#ticket negado com motivo: tool_result de erro leva o motivo ao LLM e o run termina", async ({ request, trackRun }) => {
    const queued = await startScenario(request, "ticket");
    trackRun(queued.id);
    await waitForStatus(request, queued.id, ["awaiting_approval"]);
    const approval = await pendingApprovalOf(request, queued.id);
    const reason = "Ticket duplicado: já existe o #128";

    const res = await request.post(`${API_URL}/api/approvals/${approval.id}/deny`, { headers: JSON_HEADERS, data: { reason } });
    expect(res.status(), await res.text()).toBe(200);
    expect(await res.json()).toMatchObject({ status: "denied", reason });

    const run = await waitForStatus(request, queued.id, ["succeeded", "failed"]);
    expect(run.status).toBe("succeeded");
    expect(stepsOf(run, "approval")[1]!.payload).toMatchObject({ decision: "denied", reason });
    const result = firstStep(run, "tool_result").payload;
    expect(result).toMatchObject({ tool: "create_ticket", ok: false });
    expect(result.output.error).toBe(`negado pelo humano: ${reason}`);
    expect(run.output).toContain("aprovação foi negada");
  });

  test("cancelar um run pausado em aprovação: cancelled e aprovação some das pendentes", async ({ request }) => {
    const queued = await startScenario(request, "ticket");
    await waitForStatus(request, queued.id, ["awaiting_approval"]);
    await pendingApprovalOf(request, queued.id);

    const res = await request.post(`${API_URL}/api/runs/${queued.id}/cancel`, { headers: JSON_HEADERS });
    expect(res.status(), await res.text()).toBe(200);
    expect(await res.json()).toMatchObject({ id: queued.id, status: "cancelled" });

    const run = await getRun(request, queued.id);
    expect(run.status).toBe("cancelled");
    expect(run.finished_at).not.toBeNull();
    expect((await pendingApprovals(request)).filter((a) => a.run_id === queued.id)).toEqual([]);

    const twice = await request.post(`${API_URL}/api/runs/${queued.id}/cancel`, { headers: JSON_HEADERS });
    expect(twice.status()).toBe(409);
  });
});

test.describe("critério: multi-agente (handoff Maestro → especialista e cadeia para o Revisor)", () => {
  test("#delegar: routing + handoff + run filho (parent_run_id) + Revisor em cadeia", async ({ request }) => {
    const queued = await startScenario(request, "delegar");
    const run = await waitForStatus(request, queued.id, ["succeeded", "failed"]);
    expect(run.status).toBe("succeeded");
    expect(run.agent_slug).toBe("maestro");
    expect(kindsWithoutRecall(run)).toEqual([
      "input", "guardrail", "llm_call", "tool_call", "routing", "handoff", "tool_result",
      "llm_call", "guardrail", "output", "handoff",
    ]);

    const routing = firstStep(run, "routing").payload;
    expect(routing).toMatchObject({ chosen: "operador", fallback_reason: null });
    expect(routing.options).toContain("operador");
    expect(routing.confidence).toBeGreaterThan(0);

    const [handoff, chain] = payloadsOf(run, "handoff");
    expect(handoff).toMatchObject({ to_agent: "operador", trigger: "handoff", task: "#calc quanto é (12*7)+3?" });
    expect(chain).toMatchObject({ to_agent: "revisor", trigger: "chain" });
    expect(firstStep(run, "tool_result").payload).toMatchObject({
      tool: "delegate_to_agent",
      ok: true,
      output: { agent: "operador", child_run_id: handoff.child_run_id, status: "succeeded" },
    });
    expect(run.output).toContain("87");

    // filhos: operador (handoff) e revisor (cadeia), ambos apontando para o pai
    expect(run.children.map((c) => [c.id, c.agent_slug, c.trigger, c.parent_run_id])).toEqual(
      expect.arrayContaining([
        [handoff.child_run_id, "operador", "handoff", run.id],
        [chain.child_run_id, "revisor", "chain", run.id],
      ]),
    );

    const child = await getRun(request, handoff.child_run_id);
    expect(child).toMatchObject({ parent_run_id: run.id, trigger: "handoff", status: "succeeded", agent_slug: "operador" });
    expect(firstStep(child, "tool_result").payload).toMatchObject({ tool: "calculator", output: { result: 87 } });

    const reviewer = await waitForStatus(request, chain.child_run_id, ["succeeded", "failed"]);
    expect(reviewer).toMatchObject({ parent_run_id: run.id, trigger: "chain", status: "succeeded", agent_slug: "revisor" });
    // o Revisor recebe o pedido original e a resposta do Maestro
    expect(reviewer.input).toContain(run.input);
    expect(reviewer.input).toContain(run.output!);
    expect(firstStep(reviewer, "input").payload).toMatchObject({ trigger: "chain" });
    expect(reviewer.output).toContain("Aprovada");
  });
});
