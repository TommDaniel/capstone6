import type { Agent, AgentInput, ModelInfo, ToolInfo } from "@colmeia/contracts";
import { apiGet, apiSend } from "@/lib/api";

export const agentKeys = {
  all: ["agents"] as const,
  detail: (slug: string) => ["agents", slug] as const,
};

export const catalogKeys = {
  tools: ["catalog", "tools"] as const,
  models: ["catalog", "models"] as const,
};

export function fetchAgents(signal?: AbortSignal): Promise<Agent[]> {
  return apiGet<Agent[]>("/api/agents", undefined, signal);
}

export function fetchAgent(slug: string, signal?: AbortSignal): Promise<Agent> {
  return apiGet<Agent>(`/api/agents/${encodeURIComponent(slug)}`, undefined, signal);
}

export function createAgent(input: AgentInput): Promise<Agent> {
  return apiSend<Agent>("POST", "/api/agents", input);
}

/** `PUT` parcial: só os campos alterados vão no corpo (sementes recusam mudar campos do código). */
export function updateAgent(slug: string, changes: Partial<AgentInput>): Promise<Agent> {
  return apiSend<Agent>("PUT", `/api/agents/${encodeURIComponent(slug)}`, changes);
}

export function deleteAgent(slug: string): Promise<null> {
  return apiSend<null>("DELETE", `/api/agents/${encodeURIComponent(slug)}`);
}

export function fetchTools(signal?: AbortSignal): Promise<ToolInfo[]> {
  return apiGet<ToolInfo[]>("/api/tools", undefined, signal);
}

export function fetchModels(signal?: AbortSignal): Promise<ModelInfo[]> {
  return apiGet<ModelInfo[]>("/api/models", undefined, signal);
}
