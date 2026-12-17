import { useQuery } from "@tanstack/react-query";
import { approvalKeys, fetchApprovals } from "../api";

export const APPROVALS_POLL_MS = 5_000;

/**
 * Aprovações pendentes, atualizadas a cada 5 s. Por quê polling e não SSE: a lista é pequena, muda
 * pouco e precisa aparecer em qualquer tela (badge na navegação). Um GET barato resolve.
 */
export function usePendingApprovals({ poll = true }: { poll?: boolean } = {}) {
  return useQuery({
    queryKey: approvalKeys.list("pending"),
    queryFn: ({ signal }) => fetchApprovals("pending", signal),
    refetchInterval: poll ? APPROVALS_POLL_MS : false,
    staleTime: 2_000,
  });
}

/** Quantas aprovações esperam decisão (badge da navegação). API fora = 0, sem alarde. */
export function usePendingCount(): number {
  return usePendingApprovals().data?.length ?? 0;
}
