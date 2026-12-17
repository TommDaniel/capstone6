import { useMemo } from "react";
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

/** slug → nome, para mostrar "Operador" em vez de "operador" em listas que só têm o slug. */
export function useAgentNames(): Record<string, string> {
  const agents = useAgents();
  return useMemo(() => Object.fromEntries((agents.data ?? []).map((agent) => [agent.slug, agent.name])), [agents.data]);
}
