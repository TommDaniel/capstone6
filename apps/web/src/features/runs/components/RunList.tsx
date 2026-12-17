import type { Run } from "@colmeia/contracts";
import { Link } from "react-router";
import { formatCost, formatRelative, formatTokens, truncate } from "@/lib/format";
import { HexCell } from "@/ui/HexCell";
import { LoadingRegion, Skeleton } from "@/ui/Skeleton";
import { STATUS_META, TRIGGER_LABEL } from "../status";
import { RunStatusBadge } from "./RunStatusBadge";

interface RunListProps {
  runs: Run[];
  agentNames: Record<string, string>;
}

const ROW = "grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 md:grid-cols-[4.5rem_minmax(0,1fr)_11rem_6rem_6.5rem]";

export function RunList({ runs, agentNames }: RunListProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div aria-hidden="true" className={`${ROW} hidden border-b border-line-soft px-5 py-2.5 text-2xs font-medium tracking-wide text-ink-faint uppercase md:grid`}>
        <span>Run</span>
        <span>Agente e pedido</span>
        <span>Status</span>
        <span className="text-right">Tokens</span>
        <span className="text-right">Custo</span>
      </div>
      <ul aria-label="Runs" className="divide-y divide-line-soft">
        {runs.map((run) => (
          <RunRow key={run.id} run={run} agentName={agentNames[run.agent_slug] ?? run.agent_slug} />
        ))}
      </ul>
    </div>
  );
}

function RunRow({ run, agentName }: { run: Run; agentName: string }) {
  const meta = STATUS_META[run.status];
  return (
    <li className="group relative px-5 py-4 transition-colors duration-(--duration-fast) hover:bg-surface-2/60 focus-within:bg-surface-2/60">
      <div className={ROW}>
        <div className="flex items-center gap-2 font-mono text-sm text-ink-faint tabular-nums">
          <HexCell tone={meta.tone} live={meta.active} className="h-[15px] w-[13px]" />
          <span>#{run.id}</span>
        </div>
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <Link
              to={`/runs/${run.id}`}
              className="font-semibold text-ink outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-honey"
            >
              {agentName}
            </Link>
            {run.trigger !== "manual" ? <span className="text-xs text-lavender">{TRIGGER_LABEL[run.trigger]}</span> : null}
            <span className="text-xs text-ink-faint">{formatRelative(run.created_at)}</span>
          </p>
          <p className="mt-0.5 truncate text-sm text-ink-muted">{truncate(run.input, 140)}</p>
        </div>
        <div className="col-start-2 flex items-center md:col-start-auto">
          <RunStatusBadge status={run.status} />
        </div>
        <p className="col-start-2 font-mono text-xs text-ink-muted tabular-nums md:col-start-auto md:self-center md:text-right">
          {formatTokens(run.tokens_in + run.tokens_out)}
          <span className="text-ink-faint md:hidden"> tokens · {formatCost(run.cost_usd)}</span>
        </p>
        <p className="hidden self-center text-right font-mono text-xs text-ink-muted tabular-nums md:block">{formatCost(run.cost_usd)}</p>
      </div>
    </li>
  );
}

export function RunListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <LoadingRegion label="Carregando runs" className="overflow-hidden rounded-lg border border-line bg-surface">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-line-soft px-5 py-4 last:border-0">
          <Skeleton className="h-4 w-12" />
          <div className="flex-1">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-2 h-3.5 w-3/4" />
          </div>
          <Skeleton className="hidden h-6 w-28 rounded-full md:block" />
          <Skeleton className="hidden h-4 w-16 md:block" />
        </div>
      ))}
    </LoadingRegion>
  );
}
