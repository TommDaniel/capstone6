import type { Paginated, Run, RunStatus, RunWithSteps } from "@colmeia/contracts";
import { apiGet } from "@/lib/api";

export interface RunFilters {
  agent?: string;
  status?: RunStatus;
  page: number;
}

export const runKeys = {
  all: ["runs"] as const,
  list: (filters: RunFilters) => ["runs", "list", filters] as const,
  detail: (id: number) => ["runs", "detail", id] as const,
};

export function fetchRuns(filters: RunFilters, signal?: AbortSignal): Promise<Paginated<Run>> {
  return apiGet<Paginated<Run>>("/api/runs", { agent: filters.agent, status: filters.status, page: filters.page }, signal);
}

export function fetchRun(id: number, signal?: AbortSignal): Promise<RunWithSteps> {
  return apiGet<RunWithSteps>(`/api/runs/${id}`, undefined, signal);
}
