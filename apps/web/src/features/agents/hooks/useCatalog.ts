import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { DEFAULT_SENSITIVE_TOOLS } from "../labels";
import { catalogKeys, fetchModels, fetchTools } from "../api";

/** Tools do registro do harness. Mudam só com deploy: cache longo. */
export function useTools() {
  return useQuery({ queryKey: catalogKeys.tools, queryFn: ({ signal }) => fetchTools(signal), staleTime: 10 * 60_000 });
}

/** Modelos do OpenRouter que aceitam tools (a API já filtra e guarda em cache). */
export function useModels() {
  return useQuery({ queryKey: catalogKeys.models, queryFn: ({ signal }) => fetchModels(signal), staleTime: 10 * 60_000 });
}

/** Nomes das tools sensíveis (HITL) segundo o registro; cai na lista padrão se o catálogo não vier. */
export function useSensitiveTools(): ReadonlySet<string> {
  const tools = useTools();
  return useMemo(
    () => (tools.data ? new Set(tools.data.filter((tool) => tool.is_sensitive).map((tool) => tool.name)) : DEFAULT_SENSITIVE_TOOLS),
    [tools.data],
  );
}
