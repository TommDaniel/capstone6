import type { Agent, AgentInput, Effort, ModelInfo, ProviderPrefs } from "@colmeia/contracts";
import { HARD_ITERATION_CAP } from "./labels";

/**
 * Regras puras do formulário de agente (criar/editar). Sem React aqui: validação, diferença para o
 * PUT parcial, effort filtrado pelo modelo e o mapa de erros do 422 são testados como funções.
 */

export type AgentField = keyof AgentInput;
export type FieldErrors = Partial<Record<AgentField, string[]>>;

/** Opção "Automático": o JEV Router escolhe modelo e effort por pedido (ADR 0008). */
export const JEV_ROUTER_ID = "typesafe/jev-router";
export const MAX_TOOLS = 8;
export const LIMITS = { name: 80, description: 500, instructions: 20_000 } as const;

export const ALL_EFFORTS: Effort[] = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];

/**
 * Agentes semente são versionados no código (ADR 0004): o painel só ajusta o runtime. Mesma lista
 * que a API usa para responder 422 (`reject_locked_changes`).
 */
export const SEED_LOCKED: ReadonlySet<AgentField> = new Set<AgentField>([
  "name",
  "role",
  "description",
  "instructions",
  "tools",
  "is_delegable",
  "chain_to",
]);

const FIELDS: AgentField[] = [
  "name",
  "role",
  "description",
  "instructions",
  "model",
  "effort",
  "provider_prefs",
  "mode",
  "max_iterations",
  "tools",
  "is_delegable",
  "chain_to",
];

export function emptyAgentInput(): AgentInput {
  return {
    name: "",
    role: "custom",
    description: "",
    instructions: "",
    model: JEV_ROUTER_ID,
    effort: "low",
    provider_prefs: { allow_fallbacks: true },
    mode: "loop",
    max_iterations: 6,
    tools: [],
    is_delegable: false,
    chain_to: null,
  };
}

export function agentToInput(agent: Agent): AgentInput {
  const input = {} as Record<AgentField, unknown>;
  for (const field of FIELDS) input[field] = agent[field];
  return input as AgentInput;
}

type Rule = (values: AgentInput, ownSlug?: string) => [AgentField, string] | null;

const RULES: Rule[] = [
  (v) => (v.name.trim() === "" ? ["name", "Dê um nome ao agente."] : null),
  (v) => (v.name.length > LIMITS.name ? ["name", `Use até ${LIMITS.name} caracteres.`] : null),
  (v) => (v.description.length > LIMITS.description ? ["description", `Use até ${LIMITS.description} caracteres.`] : null),
  (v) => (v.instructions.trim() === "" ? ["instructions", "Escreva as instruções (o system prompt)."] : null),
  (v) => (v.instructions.length > LIMITS.instructions ? ["instructions", "Instruções longas demais."] : null),
  (v) => (v.model.trim() === "" ? ["model", "Escolha um modelo."] : null),
  (v) =>
    Number.isInteger(v.max_iterations) && v.max_iterations >= 1 && v.max_iterations <= HARD_ITERATION_CAP
      ? null
      : ["max_iterations", `Escolha de 1 a ${HARD_ITERATION_CAP} iterações.`],
  (v) => (v.tools.length > MAX_TOOLS ? ["tools", `No máximo ${MAX_TOOLS} tools por agente.`] : null),
  (v, own) => (own !== undefined && v.chain_to === own ? ["chain_to", "Um agente não pode disparar a si mesmo em cadeia."] : null),
];

/** Validação local (mesmos limites da API, para o erro aparecer antes do envio). */
export function validateAgent(values: AgentInput, ownSlug?: string): FieldErrors {
  const errors: FieldErrors = {};
  for (const rule of RULES) {
    const result = rule(values, ownSlug);
    if (!result) continue;
    const [field, message] = result;
    errors[field] = [...(errors[field] ?? []), message];
  }
  return errors;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.values(errors).some((messages) => messages && messages.length > 0);
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Só o que mudou vai no `PUT` (parcial). Em semente isso evita o 422 de campo do código. */
export function diffAgent(original: AgentInput, values: AgentInput): Partial<AgentInput> {
  const changes: Partial<Record<AgentField, unknown>> = {};
  for (const field of FIELDS) {
    if (!sameValue(original[field], values[field])) changes[field] = values[field];
  }
  return changes as Partial<AgentInput>;
}

/** Erros do 422 chegam com chaves como `provider_prefs.sort` ou `tools.2`: agrupamos pelo campo raiz. */
export function serverFieldErrors(errors: Record<string, string[]> | undefined): FieldErrors {
  const result: FieldErrors = {};
  for (const [key, messages] of Object.entries(errors ?? {})) {
    const field = key.split(".")[0] as AgentField;
    result[field] = [...(result[field] ?? []), ...messages];
  }
  return result;
}

/** Efforts que o modelo aceita. `null` (ou modelo desconhecido) = todos. */
export function effortsFor(model: ModelInfo | undefined): Effort[] {
  const supported = model?.supported_efforts;
  if (!supported || supported.length === 0) return ALL_EFFORTS;
  return ALL_EFFORTS.filter((effort) => supported.includes(effort));
}

/** Troca de modelo: mantém o effort se ele ainda vale, senão cai no mais próximo de "baixo/médio". */
export function reconcileEffort(effort: Effort, allowed: Effort[]): Effort {
  if (allowed.includes(effort)) return effort;
  const preferred: Effort[] = ["low", "medium", "minimal", "high", "none"];
  return preferred.find((item) => allowed.includes(item)) ?? allowed[0] ?? effort;
}

/** Remove chaves vazias de `provider_prefs` (o OpenRouter trata ausência como "padrão"). */
export function cleanProviderPrefs(prefs: ProviderPrefs): ProviderPrefs {
  const isEmpty = (value: unknown) => value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
  return Object.fromEntries(Object.entries(prefs).filter(([, value]) => !isEmpty(value))) as ProviderPrefs;
}

/** Ordena o catálogo: "Automático (JEV Router)" primeiro, depois por preço de entrada. */
export function sortModels(models: ModelInfo[]): ModelInfo[] {
  return [...models].sort((a, b) => Number(b.id === JEV_ROUTER_ID) - Number(a.id === JEV_ROUTER_ID) || a.price_in_per_m - b.price_in_per_m);
}

export function filterModels(models: ModelInfo[], query: string): ModelInfo[] {
  const term = query.trim().toLowerCase();
  if (term === "") return models;
  return models.filter((model) => model.id.toLowerCase().includes(term) || model.name.toLowerCase().includes(term));
}
