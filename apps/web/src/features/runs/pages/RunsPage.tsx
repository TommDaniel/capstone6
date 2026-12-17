import { useMemo } from "react";
import { Waypoints } from "lucide-react";
import { Link } from "react-router";
import { useAgents } from "@/features/agents/hooks/useAgents";
import { buttonClass } from "@/ui/buttonClass";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorState } from "@/ui/ErrorState";
import { PageHeader } from "@/ui/PageHeader";
import { Pagination } from "@/ui/Pagination";
import { RunAgentLauncher } from "../components/RunAgentLauncher";
import { RunFiltersBar } from "../components/RunFiltersBar";
import { RunList, RunListSkeleton } from "../components/RunList";
import { useRunFilters } from "../hooks/useRunFilters";
import { useRuns } from "../hooks/useRuns";

/** Container da lista de runs: filtros na URL + paginação. */
export function RunsPage() {
  const { filters, setStatus, setAgent, setPage, clear } = useRunFilters();
  const runs = useRuns(filters);
  const agents = useAgents();
  const agentNames = useMemo(
    () => Object.fromEntries((agents.data ?? []).map((agent) => [agent.slug, agent.name])),
    [agents.data],
  );
  const total = runs.data?.meta.total;

  return (
    <>
      <PageHeader
        title="Runs"
        meta={total !== undefined ? <span className="font-mono text-sm text-ink-faint tabular-nums">{total}</span> : null}
        description="Cada execução de um agente fica gravada no ledger: status, custo e cada passo do harness."
        actions={<RunAgentLauncher />}
      />
      <RunFiltersBar filters={filters} agents={agents.data ?? []} onStatus={setStatus} onAgent={setAgent} onClear={clear} />
      <RunsBody query={runs} agentNames={agentNames} hasFilter={Boolean(filters.status || filters.agent)} onClear={clear} />
      {runs.data ? <Pagination page={filters.page} perPage={runs.data.meta.per_page} total={runs.data.meta.total} onChange={setPage} label="Páginas de runs" /> : null}
    </>
  );
}

interface RunsBodyProps {
  query: ReturnType<typeof useRuns>;
  agentNames: Record<string, string>;
  hasFilter: boolean;
  onClear: () => void;
}

function RunsBody({ query, agentNames, hasFilter, onClear }: RunsBodyProps) {
  if (query.isPending) return <RunListSkeleton />;
  if (query.isError) {
    return <ErrorState title="Não deu para carregar os runs" message={query.error.message} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  if (query.data.data.length === 0) return <RunsEmpty hasFilter={hasFilter} onClear={onClear} />;
  return <RunList runs={query.data.data} agentNames={agentNames} />;
}

function RunsEmpty({ hasFilter, onClear }: { hasFilter: boolean; onClear: () => void }) {
  const icon = <Waypoints className="size-6" strokeWidth={1.75} aria-hidden="true" />;
  if (hasFilter) {
    return (
      <EmptyState icon={icon} title="Nenhum run com esses filtros" action={<button type="button" onClick={onClear} className={buttonClass("secondary")}>Limpar filtros</button>}>
        Tente outro status ou outro agente.
      </EmptyState>
    );
  }
  return (
    <EmptyState icon={icon} title="O ledger ainda está vazio" action={<Link to="/agentes" className={buttonClass("secondary")}>Conhecer os agentes</Link>}>
      Quando um agente for executado, o run aparece aqui com cada passo: chamadas ao LLM, tools, guardrails e aprovações.
      Use “Executar agente” e escolha um dos exemplos de demonstração.
    </EmptyState>
  );
}
