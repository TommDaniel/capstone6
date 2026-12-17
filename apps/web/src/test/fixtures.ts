/** Dados SINTÉTICOS de teste (não são runs reais). Espelham os agentes semente de docs/CONTEXTO.md. */
import type { Agent, Paginated, Run, RunStep, RunWithSteps } from "@colmeia/contracts";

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
