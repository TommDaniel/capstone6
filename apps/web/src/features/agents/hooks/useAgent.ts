import { useQuery } from "@tanstack/react-query";
import { agentKeys, fetchAgent } from "../api";

export function useAgent(slug: string | undefined) {
  return useQuery({
    queryKey: agentKeys.detail(slug ?? ""),
    queryFn: ({ signal }) => fetchAgent(slug ?? "", signal),
    enabled: Boolean(slug),
  });
}
