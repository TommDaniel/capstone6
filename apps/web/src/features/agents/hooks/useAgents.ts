import { useQuery } from "@tanstack/react-query";
import type { Agent } from "@colmeia/contracts";
import { agentKeys, fetchAgents } from "../api";

/** Sementes primeiro (Maestro, Pesquisador, Operador, Revisor), depois os criados pelo usuário. */
export function sortAgents(agents: Agent[]): Agent[] {
  return [...agents].sort((a, b) => Number(b.is_seed) - Number(a.is_seed) || a.id - b.id);
}

export function useAgents() {
  return useQuery({
    queryKey: agentKeys.all,
    queryFn: ({ signal }) => fetchAgents(signal),
    select: sortAgents,
  });
}
