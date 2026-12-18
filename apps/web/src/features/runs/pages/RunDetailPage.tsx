import type { RunWithSteps } from "@colmeia/contracts";
import { ArrowLeft, CircleStop, Waypoints } from "lucide-react";
import { Link, useParams } from "react-router";
import { useAgent } from "@/features/agents/hooks/useAgent";
import { HARD_ITERATION_CAP } from "@/features/agents/labels";
import { ApiError } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { SectionCard } from "@/ui/Card";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorState } from "@/ui/ErrorState";
import { PageHeader } from "@/ui/PageHeader";
import { LoadingRegion, Skeleton } from "@/ui/Skeleton";
import { Button } from "@/ui/Button";
import { ContinueConversation } from "../components/ContinueConversation";
import { ConversationThread } from "../components/ConversationThread";
import { RunApprovals } from "../components/RunApprovals";
import { RunFacts, RunIO, RunMetrics } from "../components/RunOverview";
import { RunStatusBadge } from "../components/RunStatusBadge";
import { RunTree } from "../components/RunTree";
import { StepTimeline } from "../components/StepTimeline";
import { StreamIndicator } from "../components/StreamIndicator";
import { useCancelRun } from "../hooks/useCancelRun";
import { useElapsed } from "../hooks/useElapsed";
import { useRun } from "../hooks/useRun";
import { useRunStream, type StreamState } from "../hooks/useRunStream";
import { parseRunId } from "../params";
import { STATUS_META, TRIGGER_LABEL } from "../status";

const BACK = (
  <Link to="/runs" className="inline-flex items-center gap-1.5 text-sm text-ink-faint hover:text-ink">
    <ArrowLeft aria-hidden="true" className="size-4" />
    Runs
  </Link>
);

export function RunDetailPage() {
  const id = parseRunId(useParams().id);
  const query = useRun(id);
  // SSE só enquanto o run pode mudar; terminado, o GET já tem tudo (ADR 0006).
  const stream = useRunStream(id, { enabled: STATUS_META[query.data?.status ?? "succeeded"].active });
  if (id === undefined) return <RunNotFound />;
  if (query.isPending) return <RunDetailSkeleton />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.isNotFound) return <RunNotFound />;
    return (
      <>
        <PageHeader title={`Run #${id}`} back={BACK} />
        <ErrorState title="Não deu para carregar o run" message={query.error.message} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </>
    );
  }
  // `key`: trocar de run (filho, continuação) recomeça a tela (linha do tempo, compositor).
  return <RunDetailView key={query.data.id} run={query.data} stream={stream} />;
}

function RunDetailView({ run, stream }: { run: RunWithSteps; stream: StreamState }) {
  const agent = useAgent(run.agent_slug);
  const maxIterations = agent.data?.max_iterations ?? HARD_ITERATION_CAP;
  const live = STATUS_META[run.status].active;
  const elapsed = useElapsed(run.started_at, run.finished_at, live);
  const agentName = agent.data?.name ?? run.agent_slug;
  return (
    <>
      <PageHeader
        back={BACK}
        title={`Run #${run.id}`}
        meta={
          <span className="flex flex-wrap items-center gap-3">
            <RunStatusBadge status={run.status} />
            <StreamIndicator state={stream} />
          </span>
        }
        description={
          <span>
            {agentName} · {TRIGGER_LABEL[run.trigger]} · iniciado {formatRelative(run.created_at)}
          </span>
        }
        actions={live ? <CancelRunButton id={run.id} /> : null}
      />
      <RunApprovals run={run} />
      <RunMetrics run={run} maxIterations={maxIterations} durationMs={elapsed} />
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {run.previous_run_id ? <PreviousRun id={run.previous_run_id} agentName={agentName} /> : null}
          <RunIO run={run} />
          {live ? null : <ContinueConversation run={run} agentName={agentName} />}
          <SectionCard heading="Passos do harness" aside={<span className="font-mono text-xs text-ink-faint tabular-nums">{run.steps.length} steps</span>}>
            {run.steps.length === 0 ? (
              <p className="text-sm text-ink-faint">Nenhum step gravado ainda.</p>
            ) : (
              <StepTimeline steps={run.steps} live={live} />
            )}
          </SectionCard>
        </div>
        <div className="flex flex-col gap-4">
          <RunTree run={run} />
          <RunFacts run={run} />
        </div>
      </div>
    </>
  );
}

function PreviousRun({ id, agentName }: { id: number; agentName: string }) {
  const previous = useRun(id);
  return <ConversationThread previousId={id} previous={previous.data} loading={previous.isPending && previous.fetchStatus !== "idle"} agentName={agentName} />;
}

function CancelRunButton({ id }: { id: number }) {
  const cancel = useCancelRun(id);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="ghost" onClick={() => cancel.mutate()} disabled={cancel.isPending} icon={<CircleStop aria-hidden="true" className="size-4" />}>
        {cancel.isPending ? "Cancelando…" : "Cancelar run"}
      </Button>
      {cancel.error ? <p role="alert" className="text-xs text-ember">{cancel.error.message}</p> : null}
    </div>
  );
}

function RunNotFound() {
  return (
    <>
      <PageHeader title="Run não encontrado" back={BACK} />
      <EmptyState icon={<Waypoints className="size-6" strokeWidth={1.75} aria-hidden="true" />} title="Esse run não está no ledger">
        Confira o número do run na lista. O ledger é só de inserção, então runs não somem depois de gravados.
      </EmptyState>
    </>
  );
}

function RunDetailSkeleton() {
  return (
    <LoadingRegion label="Carregando run">
      <Skeleton className="h-4 w-16" />
      <Skeleton className="mt-6 h-10 w-48" />
      <Skeleton className="mt-3 h-5 w-full max-w-lg" />
      <Skeleton className="mt-10 h-24 w-full" />
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_20rem]">
        <Skeleton className="h-96" />
        <Skeleton className="h-64" />
      </div>
    </LoadingRegion>
  );
}
