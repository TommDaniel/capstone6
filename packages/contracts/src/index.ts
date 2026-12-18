/**
 * Contrato da API da Colmeia (fonte de verdade dos tipos no front).
 * Espelha os JSON que a API Rust devolve. Mudou aqui → mudou lá (e vice-versa).
 * Convenção: snake_case nos campos (igual ao JSON do backend), datas em ISO-8601.
 */

export type Effort = "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
export type RunMode = "single_shot" | "loop";
export type AgentRole = "orchestrator" | "researcher" | "operator" | "reviewer" | "custom";

export type RunStatus =
  | "queued"
  | "running"
  | "awaiting_approval"
  | "succeeded"
  | "failed"
  | "blocked"
  | "limit_reached"
  | "cancelled";

export type RunTrigger = "manual" | "handoff" | "chain";

export type StepKind =
  | "input"
  | "guardrail"
  | "retrieval"
  | "memory"
  | "llm_call"
  | "tool_call"
  | "tool_result"
  | "routing"
  | "approval"
  | "handoff"
  | "output"
  | "error";

/** Preferências de provedor repassadas ao OpenRouter (objeto `provider`). */
export interface ProviderPrefs {
  order?: string[];
  only?: string[];
  ignore?: string[];
  sort?: "price" | "throughput" | "latency";
  allow_fallbacks?: boolean;
  data_collection?: "allow" | "deny";
}

export interface Agent {
  id: number;
  slug: string;
  name: string;
  role: AgentRole;
  description: string;
  instructions: string;
  model: string;
  effort: Effort;
  provider_prefs: ProviderPrefs;
  mode: RunMode;
  max_iterations: number;
  tools: string[];
  is_seed: boolean;
  is_delegable: boolean;
  chain_to: string | null; // slug do agente disparado em cadeia ao terminar (ex.: revisor)
  created_at: string;
  updated_at: string;
}

export type AgentInput = Pick<
  Agent,
  | "name"
  | "role"
  | "description"
  | "instructions"
  | "model"
  | "effort"
  | "provider_prefs"
  | "mode"
  | "max_iterations"
  | "tools"
  | "is_delegable"
  | "chain_to"
>;

export interface Run {
  id: number;
  agent_id: number;
  agent_slug: string;
  parent_run_id: number | null;
  /** Fase 3 (memória soft entre runs): run anterior desta conversa, se o run continua uma. */
  previous_run_id: number | null;
  trigger: RunTrigger;
  mode: RunMode;
  status: RunStatus;
  input: string;
  output: string | null;
  error: string | null;
  limit_hit: string | null; // "iterations" | "tokens" | "time" | "tool_calls"
  iterations: number;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface RunStep {
  id: number;
  run_id: number;
  seq: number;
  kind: StepKind;
  payload: Record<string, unknown>;
  duration_ms: number | null;
  created_at: string;
}

export interface RunWithSteps extends Run {
  steps: RunStep[];
  children: Run[];
}

export interface StartRunInput {
  agent_slug: string;
  input: string;
  mode?: RunMode; // sobrescreve o modo do agente neste run
  /** Fase 3: continua a conversa de um run anterior do MESMO agente (memória soft). */
  previous_run_id?: number;
}

export interface Approval {
  id: number;
  run_id: number;
  agent_slug: string;
  tool_call_id: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  status: "pending" | "approved" | "denied";
  reason: string | null;
  decided_at: string | null;
  created_at: string;
}

/* ───────────────────────── Memória e conhecimento (fase 3) ───────────────────────── */

/** GET /api/knowledge/documents (lista) e resposta 201 de POST. */
export interface KnowledgeDocument {
  id: number;
  title: string;
  source: string; // ex.: "manual-onboarding.md" ou URL; citado nas respostas
  chars: number;
  chunks_count: number;
  created_at: string;
}

/** POST /api/knowledge/documents (JSON). `content` em texto/markdown, até 200 000 caracteres. */
export interface IngestDocumentInput {
  title: string;
  source?: string; // padrão: o título
  content: string;
}

/** GET /api/knowledge/search?q=&top_k= — o mesmo que a tool `search_knowledge` vê. */
export interface KnowledgeHit {
  document_id: number;
  document: string; // título
  source: string;
  chunk_id: number;
  score: number; // score híbrido 0..1: cosseno + bônus de palavra-chave (maior = mais parecido; < 0,3 é descartado)
  excerpt: string;
}

/** GET /api/memories?agent=<slug> — memória hard (longo prazo) por agente. */
export interface Memory {
  id: number;
  agent_slug: string;
  content: string;
  source_run_id: number | null; // run que gravou (null = cadastro manual)
  created_at: string;
}

/** POST /api/memories (cadastro manual pelo painel). */
export interface MemoryInput {
  agent_slug: string;
  content: string; // 5..1000 caracteres
}

export interface ModelInfo {
  id: string; // inclui "typesafe/jev-router" (opção "Automático")
  name: string;
  context_length: number;
  price_in_per_m: number;
  price_out_per_m: number;
  supported_efforts: Effort[] | null;
  supports_tools: boolean;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; per_page: number; total: number };
}

export interface ApiError {
  message: string;
  errors?: Record<string, string[]>;
}

/** Evento SSE de GET /api/runs/{id}/events (campo `event:` do SSE = `type`). */
export type RunEvent =
  | { type: "step"; step: RunStep }
  | { type: "status"; run_id: number; status: RunStatus }
  | { type: "done"; run: Run };

/* ───────────────────────── Payloads dos steps (fase 2) ─────────────────────────
 * Cada `RunStep.payload` tem a forma abaixo, conforme o `kind`. Todo payload tem `summary`:
 * uma frase curta em português para a linha do tempo (o front mostra `summary` e deixa o resto no JSON).
 */

export type GuardrailVerdict = "pass" | "mask" | "block";

export interface StepPayloads {
  input: { summary: string; text: string; mode: RunMode; trigger: RunTrigger };
  guardrail: {
    summary: string;
    stage: "input" | "output";
    guardrail: string; // ex.: "max_length", "prompt_injection", "secrets", "pii", "url_allowlist"
    verdict: GuardrailVerdict;
    reason: string | null;
  };
  retrieval: { summary: string; query: string; hits: { document: string; chunk_id: number; score: number; excerpt: string }[] };
  memory: { summary: string; operation: "recall" | "remember" | "soft_window"; items: string[] };
  llm_call: {
    summary: string;
    iteration: number;
    model: string;
    provider: string | null; // provedor upstream que atendeu (OpenRouter `provider`)
    effort: Effort | null;
    finish_reason: string; // "stop" | "tool_calls" | "length" | "content_filter" | "error"
    content: string | null;
    tool_calls: { id: string; name: string; arguments: Record<string, unknown> }[];
    tokens_in: number;
    tokens_out: number;
    cost_usd: number;
  };
  tool_call: { summary: string; tool_call_id: string; tool: string; arguments: Record<string, unknown>; is_sensitive: boolean };
  tool_result: { summary: string; tool_call_id: string; tool: string; ok: boolean; output: unknown; truncated: boolean };
  routing: {
    summary: string;
    router: "jev" | "llm" | "scripted";
    chosen: string; // slug do agente
    confidence: number | null; // 0..1 (JEV)
    options: string[];
    fallback_reason: string | null;
    cost_usd: number; // custo da decisão (JEV e/ou pergunta extra ao LLM), já somado ao run pai
  };
  approval: { summary: string; approval_id: number; tool: string; decision: "requested" | "approved" | "denied"; reason: string | null };
  handoff: { summary: string; to_agent: string; child_run_id: number; task: string; trigger: "handoff" | "chain" };
  output: { summary: string; text: string };
  error: { summary: string; message: string; limit: string | null };
}

export type TypedRunStep<K extends StepKind = StepKind> = Omit<RunStep, "kind" | "payload"> & {
  kind: K;
  payload: StepPayloads[K];
};

export interface ToolInfo {
  name: string;
  description: string;
  is_sensitive: boolean;
  input_schema: Record<string, unknown>;
}
