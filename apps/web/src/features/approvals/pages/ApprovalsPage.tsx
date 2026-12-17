import { Hand } from "lucide-react";
import { Link } from "react-router";
import { useAgentNames } from "@/features/agents/hooks/useAgents";
import { buttonClass } from "@/ui/buttonClass";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorState } from "@/ui/ErrorState";
import { PageHeader } from "@/ui/PageHeader";
import { LoadingRegion, Skeleton } from "@/ui/Skeleton";
import { ApprovalDecision } from "../components/ApprovalDecision";
import { usePendingApprovals } from "../hooks/usePendingApprovals";

/** Fila de decisões humanas (HITL). Atualiza sozinha a cada 5 s. */
export function ApprovalsPage() {
  const query = usePendingApprovals();
  const count = query.data?.length;
  return (
    <>
      <PageHeader
        title="Aprovações"
        meta={count !== undefined ? <span className="font-mono text-sm text-ink-faint tabular-nums">{count}</span> : null}
        description="Tools sensíveis (como abrir um ticket) pausam o run em “aguardando aprovação”. Confira os argumentos e decida: o run continua do ponto onde parou."
      />
      <ApprovalsBody query={query} />
    </>
  );
}

function ApprovalsBody({ query }: { query: ReturnType<typeof usePendingApprovals> }) {
  const agentNames = useAgentNames();
  if (query.isPending) return <ApprovalsSkeleton />;
  if (query.isError) {
    return <ErrorState title="Não deu para carregar as aprovações" message={query.error.message} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  if (query.data.length === 0) {
    return (
      <EmptyState
        icon={<Hand className="size-6" strokeWidth={1.75} aria-hidden="true" />}
        title="Nada esperando por você"
        action={<Link to="/agentes/operador" className={buttonClass("secondary")}>Testar com o Operador</Link>}
      >
        Quando um agente pedir uma tool sensível, o pedido aparece aqui com os argumentos exatos. Experimente executar o
        Operador com <code className="font-mono text-ink">#ticket</code>.
      </EmptyState>
    );
  }
  return (
    <ul aria-label="Aprovações pendentes" className="grid gap-4 xl:grid-cols-2">
      {query.data.map((approval) => (
        <li key={approval.id} className="min-w-0">
          <ApprovalDecision approval={approval} agentName={agentNames[approval.agent_slug]} />
        </li>
      ))}
    </ul>
  );
}

function ApprovalsSkeleton() {
  return (
    <LoadingRegion label="Carregando aprovações" className="grid gap-4 xl:grid-cols-2">
      {[0, 1].map((index) => (
        <Skeleton key={index} className="h-72 rounded-lg" />
      ))}
    </LoadingRegion>
  );
}
