import { Bot } from "lucide-react";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorState } from "@/ui/ErrorState";
import { PageHeader } from "@/ui/PageHeader";
import { AgentGrid, AgentGridSkeleton } from "../components/AgentGrid";
import { RunAgentButton } from "../components/RunAgentButton";
import { useAgents } from "../hooks/useAgents";

/** Container: busca os agentes e escolhe o estado (carregando, erro, vazio, lista). */
export function AgentsPage() {
  const agents = useAgents();
  const count = agents.data?.length;
  return (
    <>
      <PageHeader
        title="Agentes"
        meta={count !== undefined ? <span className="font-mono text-sm text-ink-faint tabular-nums">{count}</span> : null}
        description="Cada agente é uma configuração do harness: papel, instruções, modelo, tools permitidas e limites do loop."
        actions={<RunAgentButton />}
      />
      <AgentsBody query={agents} />
    </>
  );
}

function AgentsBody({ query }: { query: ReturnType<typeof useAgents> }) {
  if (query.isPending) return <AgentGridSkeleton />;
  if (query.isError) {
    return (
      <ErrorState
        title="Não deu para carregar os agentes"
        message={query.error.message}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  if (query.data.length === 0) {
    return (
      <EmptyState icon={<Bot className="size-6" strokeWidth={1.75} aria-hidden="true" />} title="Nenhum agente ainda">
        Os quatro agentes semente (Maestro, Pesquisador, Operador e Revisor) aparecem aqui assim que a API
        popular o banco. Suba o ambiente com <code className="font-mono text-ink">docker compose up</code>.
      </EmptyState>
    );
  }
  return <AgentGrid agents={query.data} />;
}
