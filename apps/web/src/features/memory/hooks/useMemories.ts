import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Memory } from "@colmeia/contracts";
import { createMemory, deleteMemory, fetchMemories, memoryKeys } from "../api";

/** Fatos de longo prazo (memória hard) de um agente. */
export function useMemories(slug: string) {
  return useQuery({ queryKey: memoryKeys.byAgent(slug), queryFn: ({ signal }) => fetchMemories(slug, signal) });
}

/** Cadastro manual: o fato novo entra no topo da lista sem esperar o GET. */
export function useCreateMemory(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (content: string) => createMemory({ agent_slug: slug, content }),
    onSuccess: (memory) => {
      client.setQueryData<Memory[]>(memoryKeys.byAgent(slug), (list = []) => [memory, ...list.filter((item) => item.id !== memory.id)]);
      void client.invalidateQueries({ queryKey: memoryKeys.byAgent(slug) });
    },
  });
}

export function useDeleteMemory(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteMemory(id),
    onSuccess: (_, id) => {
      client.setQueryData<Memory[]>(memoryKeys.byAgent(slug), (list = []) => list.filter((item) => item.id !== id));
    },
  });
}
