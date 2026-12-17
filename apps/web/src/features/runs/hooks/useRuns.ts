import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchRuns, runKeys, type RunFilters } from "../api";
import { isActiveStatus } from "../status";

/** Lista paginada. Mantém a página anterior na tela enquanto a próxima carrega (sem "piscar"). */
export function useRuns(filters: RunFilters) {
  return useQuery({
    queryKey: runKeys.list(filters),
    queryFn: ({ signal }) => fetchRuns(filters, signal),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => (query.state.data?.data.some((run) => isActiveStatus(run.status)) ? 5_000 : false),
  });
}
