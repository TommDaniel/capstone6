import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import type { RunStatus } from "@colmeia/contracts";
import type { RunFilters } from "../api";
import { parsePage } from "../params";
import { isRunStatus } from "../status";

/**
 * Filtros da lista de runs guardados na URL (`?status=&agent=&page=`): o link é compartilhável e o
 * botão voltar do navegador funciona. Trocar filtro volta para a página 1.
 */
export function useRunFilters() {
  const [params, setParams] = useSearchParams();

  const filters: RunFilters = useMemo(() => {
    const status = params.get("status");
    return {
      agent: params.get("agent") ?? undefined,
      status: isRunStatus(status) ? status : undefined,
      page: parsePage(params.get("page")),
    };
  }, [params]);

  const update = useCallback(
    (key: "agent" | "status" | "page", value: string | undefined) => {
      setParams((current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== "page") next.delete("page");
        return next;
      });
    },
    [setParams],
  );

  return {
    filters,
    setStatus: (status: RunStatus | undefined) => update("status", status),
    setAgent: (agent: string | undefined) => update("agent", agent),
    setPage: (page: number) => update("page", page > 1 ? String(page) : undefined),
    clear: () => setParams(new URLSearchParams()),
  };
}
