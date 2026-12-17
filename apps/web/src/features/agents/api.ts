import type { Agent } from "@colmeia/contracts";
import { apiGet } from "@/lib/api";

export const agentKeys = {
  all: ["agents"] as const,
  detail: (slug: string) => ["agents", slug] as const,
};

export function fetchAgents(signal?: AbortSignal): Promise<Agent[]> {
  return apiGet<Agent[]>("/api/agents", undefined, signal);
}

export function fetchAgent(slug: string, signal?: AbortSignal): Promise<Agent> {
  return apiGet<Agent>(`/api/agents/${encodeURIComponent(slug)}`, undefined, signal);
}
