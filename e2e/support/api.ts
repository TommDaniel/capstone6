import type { APIRequestContext } from "@playwright/test";

/** URL da API vista do runner (fora do Docker). Igual à que o front usa no navegador. */
export const API_URL = process.env.API_URL ?? "http://localhost:8080";
export const WEB_ORIGIN = process.env.WEB_URL ?? "http://localhost:3000";

/**
 * Os 4 agentes semente e o modelo barato escolhido para cada um (ADR 0008).
 * Se alguém trocar o modelo de uma semente no seed, este teste avisa: é decisão de projeto.
 */
export const SEEDS = [
  { slug: "maestro", name: "Maestro", role: "orchestrator", roleLabel: "Orquestrador", model: "deepseek/deepseek-v4.1-flash" },
  { slug: "pesquisador", name: "Pesquisador", role: "researcher", roleLabel: "Pesquisador", model: "google/gemini-3.5-flash-lite" },
  { slug: "operador", name: "Operador", role: "operator", roleLabel: "Operador", model: "openai/gpt-6-luna" },
  { slug: "revisor", name: "Revisor", role: "reviewer", roleLabel: "Revisor", model: "anthropic/claude-haiku-5.5" },
] as const;

export interface AgentInput {
  name: string;
  role: string;
  description: string;
  instructions: string;
  model: string;
  effort: string;
  provider_prefs: Record<string, unknown>;
  mode: "single_shot" | "loop";
  max_iterations: number;
  tools: string[];
  is_delegable: boolean;
  chain_to: string | null;
}

export interface AgentJson extends AgentInput {
  id: number;
  slug: string;
  is_seed: boolean;
  created_at: string;
  updated_at: string;
}

/** Nome único por teste/worker: os testes rodam em paralelo e o nome do agente é único na API. */
export function uniqueAgentName(prefix = "QA E2E"): string {
  const salt = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  return `${prefix} ${salt}`;
}

export function validAgentInput(overrides: Partial<AgentInput> = {}): AgentInput {
  return {
    name: uniqueAgentName(),
    role: "custom",
    description: "Agente criado pelo E2E para provar o CRUD ponta a ponta.",
    instructions: "Você é um agente de teste. Responda apenas 'ok'.",
    model: "openai/gpt-5-nano",
    effort: "low",
    provider_prefs: {},
    mode: "single_shot",
    max_iterations: 3,
    tools: ["calculator"],
    is_delegable: false,
    chain_to: null,
    ...overrides,
  };
}

export const JSON_HEADERS = { accept: "application/json", "content-type": "application/json" };

/** Remove um agente dinâmico ignorando 404 (o próprio teste pode já ter apagado). */
export async function deleteAgentQuietly(request: APIRequestContext, slug: string): Promise<void> {
  const res = await request.delete(`${API_URL}/api/agents/${slug}`, { headers: JSON_HEADERS });
  if (![204, 404].includes(res.status())) {
    throw new Error(`Limpeza falhou para ${slug}: HTTP ${res.status()} ${await res.text()}`);
  }
}
