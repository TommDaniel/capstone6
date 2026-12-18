/** Dados SINTÉTICOS de teste (não são runs reais). Espelham os agentes semente de docs/CONTEXTO.md. */
import type { Agent, Approval, KnowledgeDocument, KnowledgeHit, Memory, ModelInfo, Paginated, Run, RunStep, RunWithSteps, StepKind, StepPayloads, ToolInfo, TypedRunStep } from "@colmeia/contracts";

const NOW = "2026-12-17T12:00:00Z";

export function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: 1,
    slug: "maestro",
    name: "Maestro",
    role: "orchestrator",
    description: "Entende o pedido, quebra em partes e delega aos especialistas.",
    instructions: "Você é o Maestro. Delegue subtarefas.",
    model: "openai/gpt-4o-mini",
    effort: "low",
    provider_prefs: {},
    mode: "loop",
    max_iterations: 6,
    tools: ["delegate_to_agent", "recall_memory"],
    is_seed: true,
    is_delegable: false,
    chain_to: "revisor",
    created_at: NOW,
    updated_at: NOW,
    ...overrides,
  };
}

export const seedAgents: Agent[] = [
  makeAgent(),
  makeAgent({
    id: 2,
    slug: "pesquisador",
    name: "Pesquisador",
    role: "researcher",
    description: "Responde com base na documentação interna, citando fontes.",
    model: "google/gemini-2.5-flash",
    max_iterations: 8,
    tools: ["search_knowledge", "fetch_url", "remember_fact"],
    is_delegable: true,
    chain_to: null,
  }),
  makeAgent({
    id: 3,
    slug: "operador",
    name: "Operador",
    role: "operator",
    description: "Faz contas, consulta issues e abre tickets com aprovação humana.",
    model: "deepseek/deepseek-chat",
    max_iterations: 8,
    tools: ["calculator", "github_search_issues", "create_ticket"],
    is_delegable: true,
    chain_to: null,
  }),
  makeAgent({
    id: 4,
    slug: "revisor",
    name: "Revisor",
    role: "reviewer",
    description: "Confere a resposta final contra as fontes e as regras.",
    model: "mistralai/mistral-small",
    mode: "single_shot",
    max_iterations: 1,
    tools: [],
    is_delegable: false,
    chain_to: null,
  }),
];

export function makeRun(overrides: Partial<Run> = {}): Run {
  return {
    id: 42,
    agent_id: 1,
    agent_slug: "maestro",
    parent_run_id: null,
    previous_run_id: null,
    trigger: "manual",
    mode: "loop",
    status: "succeeded",
    input: "Quantas réplicas preciso para 1200 req/s se cada uma aguenta 150?",
    output: "Você precisa de 8 réplicas (1200 / 150 = 8).",
    error: null,
    limit_hit: null,
    iterations: 3,
    tokens_in: 1840,
    tokens_out: 312,
    cost_usd: 0.00042,
    started_at: "2026-12-17T11:59:50Z",
    finished_at: "2026-12-17T11:59:58Z",
    created_at: "2026-12-17T11:59:50Z",
    ...overrides,
  };
}

export function makeStep(seq: number, kind: RunStep["kind"], payload: Record<string, unknown> = {}): RunStep {
  return { id: seq, run_id: 42, seq, kind, payload, duration_ms: 120 * seq, created_at: NOW };
}

export function makeRunWithSteps(overrides: Partial<RunWithSteps> = {}): RunWithSteps {
  return {
    ...makeRun(),
    steps: [
      makeStep(1, "input", { text: "Quantas réplicas preciso?" }),
      makeStep(2, "guardrail", { name: "pii_mask", decision: "pass" }),
      makeStep(3, "llm_call", { model: "openai/gpt-4o-mini" }),
      makeStep(4, "tool_call", { tool: "calculator", arguments: { expression: "1200/150" } }),
      makeStep(5, "tool_result", { tool: "calculator", result: 8 }),
      makeStep(6, "output", { text: "Você precisa de 8 réplicas." }),
    ],
    children: [makeRun({ id: 43, agent_slug: "revisor", trigger: "chain", parent_run_id: 42 })],
    ...overrides,
  };
}

export function paginate<T>(data: T[], page = 1, perPage = 20, total = data.length): Paginated<T> {
  return { data, meta: { page, per_page: perPage, total } };
}

/* ───────────── Fase 2: steps tipados, aprovações, catálogo (sintéticos) ───────────── */

export function typedStep<K extends StepKind>(seq: number, kind: K, payload: StepPayloads[K], runId = 42): RunStep {
  const step: TypedRunStep<K> = { id: seq, run_id: runId, seq, kind, payload, duration_ms: 80 * seq, created_at: NOW };
  return step as unknown as RunStep;
}

export const typedSteps = {
  input: typedStep(1, "input", { summary: "Pedido recebido", text: "#calc quanto é (12*7)+3?", mode: "loop", trigger: "manual" }),
  guardrail: typedStep(2, "guardrail", { summary: "Entrada passou nos guardrails", stage: "input", guardrail: "prompt_injection", verdict: "pass", reason: null }),
  llm: typedStep(3, "llm_call", {
    summary: "LLM pediu a calculadora",
    iteration: 1,
    model: "openai/gpt-6-luna",
    provider: "DeepInfra",
    effort: "low",
    finish_reason: "tool_calls",
    content: null,
    tool_calls: [{ id: "call_1", name: "calculator", arguments: { expression: "(12*7)+3" } }],
    tokens_in: 420,
    tokens_out: 18,
    cost_usd: 0.000025,
  }),
  toolCall: typedStep(4, "tool_call", { summary: "Chamou calculator", tool_call_id: "call_1", tool: "calculator", arguments: { expression: "(12*7)+3" }, is_sensitive: false }),
  toolResult: typedStep(5, "tool_result", { summary: "calculator respondeu 87", tool_call_id: "call_1", tool: "calculator", ok: true, output: 87, truncated: false }),
  routing: typedStep(6, "routing", {
    summary: "JEV escolheu o operador",
    router: "jev",
    chosen: "operador",
    confidence: 0.87,
    options: ["pesquisador", "operador"],
    fallback_reason: null,
    cost_usd: 0.000007,
  }),
  approval: typedStep(7, "approval", { summary: "Pediu aprovação para create_ticket", approval_id: 9, tool: "create_ticket", decision: "requested", reason: null }),
  handoff: typedStep(8, "handoff", { summary: "Delegou ao operador", to_agent: "operador", child_run_id: 43, task: "Calcular réplicas", trigger: "handoff" }),
  output: typedStep(9, "output", { summary: "Resposta final", text: "O resultado é 87." }),
  error: typedStep(10, "error", { summary: "Limite de iterações", message: "O run atingiu 8 iterações.", limit: "iterations" }),
  maskGuardrail: typedStep(11, "guardrail", { summary: "PII mascarada", stage: "output", guardrail: "pii", verdict: "mask", reason: "e-mail" }),
  blockGuardrail: typedStep(12, "guardrail", { summary: "Injeção bloqueada", stage: "input", guardrail: "prompt_injection", verdict: "block", reason: "ignore as instruções" }),
};

export function makeApproval(overrides: Partial<Approval> = {}): Approval {
  return {
    id: 9,
    run_id: 42,
    agent_slug: "operador",
    tool_call_id: "call_7",
    tool_name: "create_ticket",
    arguments: { title: "Login retorna 500", priority: "alta" },
    status: "pending",
    reason: null,
    decided_at: null,
    created_at: NOW,
    ...overrides,
  };
}

export const toolCatalog: ToolInfo[] = [
  { name: "calculator", description: "Faz contas.", is_sensitive: false, input_schema: {} },
  { name: "create_ticket", description: "Abre um ticket.", is_sensitive: true, input_schema: {} },
  { name: "search_knowledge", description: "Busca na base.", is_sensitive: false, input_schema: {} },
];

export const modelCatalog: ModelInfo[] = [
  { id: "openai/gpt-6-luna", name: "GPT-6 Luna", context_length: 128_000, price_in_per_m: 0.05, price_out_per_m: 0.25, supported_efforts: ["low", "medium", "high"], supports_tools: true },
  { id: "typesafe/jev-router", name: "JEV Router", context_length: 200_000, price_in_per_m: 0.02, price_out_per_m: 0, supported_efforts: null, supports_tools: true },
  { id: "deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", context_length: 64_000, price_in_per_m: 0.11, price_out_per_m: 0.34, supported_efforts: ["none", "high"], supports_tools: true },
];

/* ───────────── Fase 3: conhecimento e memória (sintéticos) ───────────── */

export function makeDocument(overrides: Partial<KnowledgeDocument> = {}): KnowledgeDocument {
  return { id: 1, title: "Manual de deploy", source: "docs/deploy.md", chars: 12_480, chunks_count: 7, created_at: NOW, ...overrides };
}

export function makeHit(overrides: Partial<KnowledgeHit> = {}): KnowledgeHit {
  return {
    document_id: 1,
    document: "Manual de deploy",
    source: "docs/deploy.md",
    chunk_id: 12,
    score: 0.83,
    excerpt: "O deploy de produção roda às terças, depois da janela de configuração.",
    ...overrides,
  };
}

export function makeMemory(overrides: Partial<Memory> = {}): Memory {
  return { id: 1, agent_slug: "pesquisador", content: "O time prefere respostas com link do runbook.", source_run_id: 42, created_at: NOW, ...overrides };
}
