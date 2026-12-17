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
}

export interface Approval {
  id: number;
  run_id: number;
  tool_name: string;
  arguments: Record<string, unknown>;
  status: "pending" | "approved" | "denied";
  reason: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface ToolInfo {
  name: string;
  description: string;
  is_sensitive: boolean;
  input_schema: Record<string, unknown>;
}

export interface ModelInfo {
  id: string;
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

/** Evento SSE de GET /api/runs/{id}/events */
export type RunEvent =
  | { type: "step"; step: RunStep }
  | { type: "status"; run_id: number; status: RunStatus }
  | { type: "done"; run: Run };
