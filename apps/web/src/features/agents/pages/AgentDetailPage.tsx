import { ArrowLeft, Bot, Pencil, Waypoints } from "lucide-react";
import { Link, useParams } from "react-router";
import { ApiError } from "@/lib/api";
import { buttonClass } from "@/ui/buttonClass";
import { cn } from "@/ui/cn";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorState } from "@/ui/ErrorState";
import { PageHeader } from "@/ui/PageHeader";
import { LoadingRegion, Skeleton } from "@/ui/Skeleton";
import { TONE_CHIP } from "@/ui/tone";
import type { Agent } from "@colmeia/contracts";
import { AgentBadges } from "../components/AgentBadges";
import { AgentInstructions, AgentLimits, AgentTools } from "../components/AgentDetail";
import { AgentMemory } from "@/features/memory/components/AgentMemory";
import { RunAgentLauncher } from "@/features/runs/components/RunAgentLauncher";
import { useAgent } from "../hooks/useAgent";
import { useSensitiveTools } from "../hooks/useCatalog";
import { ROLE_META } from "../labels";

const BACK = (
  <Link to="/agentes" className="inline-flex items-center gap-1.5 text-sm text-ink-faint hover:text-ink">
    <ArrowLeft aria-hidden="true" className="size-4" />
    Agentes
  </Link>
);

export function AgentDetailPage() {
  const { slug } = useParams();
  const query = useAgent(slug);
  if (query.isPending) return <AgentDetailSkeleton />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.isNotFound) return <AgentNotFound slug={slug} />;
    return (
      <>
        <PageHeader title="Agente" back={BACK} />
        <ErrorState title="Não deu para carregar o agente" message={query.error.message} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </>
    );
  }
  return <AgentDetailView agent={query.data} />;
}

function AgentDetailView({ agent }: { agent: Agent }) {
  const sensitiveTools = useSensitiveTools();
  const role = ROLE_META[agent.role];
  return (
    <>
      <PageHeader
        back={BACK}
        title={agent.name}
        meta={
          <span className={cn("inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium", TONE_CHIP[role.tone])}>
            <role.icon aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
            {role.label}
          </span>
        }
        description={
          <div className="flex flex-col gap-3">
            <span>{agent.description}</span>
            <AgentBadges agent={agent} />
          </div>
        }
        actions={
          <>
            <Link to={`/runs?agent=${agent.slug}`} className={buttonClass("secondary")}>
              <Waypoints aria-hidden="true" className="size-4" strokeWidth={1.75} />
              Ver runs
            </Link>
            <Link to={`/agentes/${agent.slug}/editar`} className={buttonClass("secondary")}>
              <Pencil aria-hidden="true" className="size-4" strokeWidth={1.75} />
              Editar
            </Link>
            <RunAgentLauncher agentSlug={agent.slug} agentName={agent.name} />
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <AgentInstructions instructions={agent.instructions} />
          <AgentTools tools={agent.tools} sensitiveTools={sensitiveTools} />
        </div>
        <div className="flex flex-col gap-4">
          <AgentLimits agent={agent} />
          <AgentMemory slug={agent.slug} agentName={agent.name} />
        </div>
      </div>
    </>
  );
}

function AgentNotFound({ slug }: { slug: string | undefined }) {
  return (
    <>
      <PageHeader title="Agente não encontrado" back={BACK} />
      <EmptyState icon={<Bot className="size-6" strokeWidth={1.75} aria-hidden="true" />} title={`Não existe agente "${slug ?? ""}"`}>
        Ele pode ter sido removido. Agentes semente nunca somem; agentes criados pelo painel podem ser apagados.
      </EmptyState>
    </>
  );
}

function AgentDetailSkeleton() {
  return (
    <LoadingRegion label="Carregando agente">
      <Skeleton className="h-4 w-20" />
      <Skeleton className="mt-6 h-10 w-64" />
      <Skeleton className="mt-3 h-5 w-full max-w-xl" />
      <div className="mt-10 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </LoadingRegion>
  );
}
