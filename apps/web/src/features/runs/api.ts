import type { Paginated, Run, RunStatus, RunWithSteps, StartRunInput } from "@colmeia/contracts";
import { apiGet, apiSend, buildUrl } from "@/lib/api";

export interface RunFilters {
  agent?: string;
  status?: RunStatus;
  page: number;
}

export const runKeys = {
  all: ["runs"] as const,
  list: (filters: RunFilters) => ["runs", "list", filters] as const,
  detail: (id: number) => ["runs", "detail", id] as const,
  /** Estado da conexão SSE do run (não vem da API: o hook do stream escreve aqui). */
  stream: (id: number) => ["runs", "stream", id] as const,
};

export function fetchRuns(filters: RunFilters, signal?: AbortSignal): Promise<Paginated<Run>> {
  return apiGet<Paginated<Run>>("/api/runs", { agent: filters.agent, status: filters.status, page: filters.page }, signal);
}

export function fetchRun(id: number, signal?: AbortSignal): Promise<RunWithSteps> {
  return apiGet<RunWithSteps>(`/api/runs/${id}`, undefined, signal);
}

/** `POST /api/runs` → 202 com o run `queued`. Quem executa é o worker (ADR 0010). */
export function startRun(input: StartRunInput): Promise<Run> {
  return apiSend<Run>("POST", "/api/runs", input);
}

export function cancelRun(id: number): Promise<Run> {
  return apiSend<Run>("POST", `/api/runs/${id}/cancel`);
}

/** URL do SSE do run (`GET /api/runs/{id}/events`, ADR 0006). */
export function runEventsUrl(id: number): string {
  return buildUrl(`/api/runs/${id}/events`);
}
