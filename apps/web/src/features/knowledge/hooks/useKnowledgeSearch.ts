import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { knowledgeKeys, searchKnowledge } from "../api";

export const TOP_K_OPTIONS = [3, 5, 8] as const;
export type TopK = (typeof TOP_K_OPTIONS)[number];
const DEFAULT_TOP_K: TopK = 5;

function parseTopK(value: string | null): TopK {
  const found = TOP_K_OPTIONS.find((option) => String(option) === value);
  return found ?? DEFAULT_TOP_K;
}

/**
 * Consulta do laboratório de busca guardada na URL (`?q=…&top_k=…`): a busca vira um link
 * compartilhável e o botão voltar funciona, como os filtros de runs.
 */
export function useSearchParamsQuery() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q")?.trim() ?? "";
  const topK = parseTopK(params.get("top_k"));

  function submit(nextQ: string, nextTopK: TopK) {
    const next = new URLSearchParams(params);
    if (nextQ.trim()) next.set("q", nextQ.trim());
    else next.delete("q");
    if (nextTopK === DEFAULT_TOP_K) next.delete("top_k");
    else next.set("top_k", String(nextTopK));
    setParams(next, { replace: false });
  }

  return { q, topK, submit };
}

/** Busca por similaridade. Só dispara com consulta; mantém o resultado anterior enquanto busca o novo. */
export function useKnowledgeSearch(q: string, topK: number) {
  return useQuery({
    queryKey: knowledgeKeys.search(q, topK),
    queryFn: ({ signal }) => searchKnowledge(q, topK, signal),
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
  });
}
