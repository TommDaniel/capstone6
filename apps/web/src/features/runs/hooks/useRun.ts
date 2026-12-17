import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchRun, runKeys } from "../api";
import { isActiveStatus } from "../status";
import type { StreamState } from "./useRunStream";

export const POLL_MS = 2_000;

/**
 * Um run com steps e filhos. Enquanto o run está ativo e o SSE **não** está ao vivo, atualiza a
 * cada 2 s (fallback). Com o SSE conectado, quem atualiza o cache é o `useRunStream`.
 */
export function useRun(id: number | undefined) {
  const client = useQueryClient();
  return useQuery({
    queryKey: runKeys.detail(id ?? 0),
    queryFn: ({ signal }) => fetchRun(id ?? 0, signal),
    enabled: id !== undefined && Number.isInteger(id) && id > 0,
    refetchInterval: (query) => {
      if (!isActiveStatus(query.state.data?.status)) return false;
      const stream = client.getQueryData<StreamState>(runKeys.stream(id ?? 0));
      return stream === "live" ? false : POLL_MS;
    },
  });
}
