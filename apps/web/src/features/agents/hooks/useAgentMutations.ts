import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Agent, AgentInput } from "@colmeia/contracts";
import { agentKeys, createAgent, deleteAgent, updateAgent } from "../api";

function useAgentCache() {
  const client = useQueryClient();
  return (agent: Agent) => {
    client.setQueryData(agentKeys.detail(agent.slug), agent);
    void client.invalidateQueries({ queryKey: agentKeys.all, exact: true });
  };
}

export function useCreateAgent() {
  const store = useAgentCache();
  return useMutation({ mutationFn: (input: AgentInput) => createAgent(input), onSuccess: store });
}

export function useUpdateAgent(slug: string) {
  const store = useAgentCache();
  return useMutation({ mutationFn: (changes: Partial<AgentInput>) => updateAgent(slug, changes), onSuccess: store });
}

export function useDeleteAgent(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => deleteAgent(slug),
    onSuccess: () => {
      client.removeQueries({ queryKey: agentKeys.detail(slug) });
      void client.invalidateQueries({ queryKey: agentKeys.all, exact: true });
    },
  });
}
