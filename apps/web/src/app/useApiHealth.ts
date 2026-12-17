import { useQuery } from "@tanstack/react-query";
import { pingApi } from "@/lib/api";

export type ApiHealth = "checking" | "online" | "offline";

/** Ping periódico em `/api/health` para o selo de status no topo. */
export function useApiHealth(intervalMs = 15_000): ApiHealth {
  const query = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => pingApi(signal),
    refetchInterval: intervalMs,
    retry: false,
    staleTime: 0,
  });
  if (query.isPending) return "checking";
  return query.data ? "online" : "offline";
}
