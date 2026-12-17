import { useQuery } from "@tanstack/react-query";
import { fetchRun, runKeys } from "../api";
import { isActiveStatus } from "../status";

/**
 * Um run com steps e filhos. Enquanto o run está ativo, atualiza a cada 2s.
 * Na fase 2 o polling dá lugar ao SSE (`GET /api/runs/{id}/events`).
 */
export function useRun(id: number | undefined) {
  return useQuery({
    queryKey: runKeys.detail(id ?? 0),
    queryFn: ({ signal }) => fetchRun(id ?? 0, signal),
    enabled: id !== undefined && Number.isInteger(id) && id > 0,
    refetchInterval: (query) => (isActiveStatus(query.state.data?.status) ? 2_000 : false),
  });
}
