import type { Run, RunWithSteps } from "@colmeia/contracts";
import { Link } from "react-router";
import { ArrowUpRight, Gauge } from "lucide-react";
import { formatCost, formatDateTime, formatDuration, formatNumber, runDurationMs } from "@/lib/format";
import { CombMeter } from "@/ui/CombMeter";
import { SectionCard } from "@/ui/Card";
import { STATUS_META, TRIGGER_LABEL, limitLabel } from "../status";
import { RunStatusBadge } from "./RunStatusBadge";

function Metric({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-faint">{label}</dt>
      <dd className="mt-1 font-mono text-lg text-ink tabular-nums">{children}</dd>
    </div>
  );
}

/** Números do run: iterações contra o limite (favo), tokens, custo e duração. */
export function RunMetrics({ run, maxIterations }: { run: Run; maxIterations: number }) {
  const meta = STATUS_META[run.status];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 rounded-lg border border-line bg-surface p-5 md:grid-cols-4">
      <div className="col-span-2 md:col-span-1">
        <dt className="text-xs text-ink-faint">Iterações</dt>
        <dd className="mt-1.5 flex items-center gap-3">
          <CombMeter value={run.iterations} max={maxIterations} tone={meta.tone} live={meta.active} label={`Iterações usadas: ${run.iterations} de ${maxIterations}`} />
          <span className="font-mono text-sm text-ink tabular-nums">
            {run.iterations}<span className="text-ink-faint">/{maxIterations}</span>
          </span>
        </dd>
      </div>
      <Metric label="Tokens (entrada / saída)">
        {formatNumber(run.tokens_in)} <span className="text-ink-faint">/</span> {formatNumber(run.tokens_out)}
      </Metric>
      <Metric label="Custo">{formatCost(run.cost_usd)}</Metric>
      <Metric label="Duração">{formatDuration(runDurationMs(run.started_at, run.finished_at))}</Metric>
    </dl>
  );
}

/** Pedido, resposta e erro do run, cada um no seu bloco. */
export function RunIO({ run }: { run: Run }) {
  return (
    <div className="flex flex-col gap-4">
      <SectionCard heading="Pedido">
        <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink">{run.input}</p>
      </SectionCard>
      {run.limit_hit ? (
        <div role="note" className="flex items-center gap-3 rounded-lg border border-marigold/35 bg-marigold/10 px-5 py-3.5 text-sm text-ink">
          <Gauge aria-hidden="true" className="size-5 shrink-0 text-marigold" strokeWidth={1.75} />
          O harness parou o run ao atingir o limite de <strong className="font-semibold">{limitLabel(run.limit_hit)}</strong>.
        </div>
      ) : null}
      {run.error ? (
        <SectionCard heading="Erro" className="border-ember/40">
          <p className="font-mono text-sm whitespace-pre-wrap text-ember">{run.error}</p>
        </SectionCard>
      ) : null}
      <SectionCard heading="Resposta">
        {run.output ? (
          <p className="max-w-[72ch] text-sm leading-relaxed whitespace-pre-wrap text-ink">{run.output}</p>
        ) : (
          <p className="text-sm text-ink-faint">{STATUS_META[run.status].active ? "O run ainda não terminou." : "Este run terminou sem resposta."}</p>
        )}
      </SectionCard>
    </div>
  );
}

/** Ficha lateral: agente, gatilho, run pai, horários. */
export function RunFacts({ run }: { run: RunWithSteps }) {
  return (
    <SectionCard heading="Detalhes">
      <dl className="flex flex-col gap-3 text-sm">
        <Fact term="Status"><RunStatusBadge status={run.status} /></Fact>
        <Fact term="Agente">
          <Link to={`/agentes/${run.agent_slug}`} className="text-honey underline-offset-4 hover:underline">{run.agent_slug}</Link>
        </Fact>
        <Fact term="Gatilho">{TRIGGER_LABEL[run.trigger]}</Fact>
        <Fact term="Modo">{run.mode === "loop" ? "loop" : "single-shot"}</Fact>
        {run.parent_run_id ? (
          <Fact term="Run pai">
            <Link to={`/runs/${run.parent_run_id}`} className="font-mono text-honey underline-offset-4 hover:underline">#{run.parent_run_id}</Link>
          </Fact>
        ) : null}
        <Fact term="Criado">{formatDateTime(run.created_at)}</Fact>
        {run.finished_at ? <Fact term="Terminou">{formatDateTime(run.finished_at)}</Fact> : null}
      </dl>
    </SectionCard>
  );
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-xs text-ink-faint">{term}</dt>
      <dd className="min-w-0 truncate text-right text-ink-muted">{children}</dd>
    </div>
  );
}

/** Runs filhos: handoffs do Maestro e o Revisor em cadeia. */
export function ChildRuns({ runs }: { runs: Run[] }) {
  if (runs.length === 0) return null;
  return (
    <SectionCard heading="Runs filhos" aside={<span className="font-mono text-xs text-ink-faint">{runs.length}</span>}>
      <ul aria-label="Runs filhos" className="flex flex-col gap-2">
        {runs.map((child) => (
          <li key={child.id}>
            <Link
              to={`/runs/${child.id}`}
              className="flex items-center justify-between gap-3 rounded-md border border-line-soft px-3 py-2.5 text-sm transition-colors hover:border-honey/40 hover:bg-surface-2/60"
            >
              <span className="min-w-0">
                <span className="font-mono text-ink-faint">#{child.id}</span>{" "}
                <span className="font-medium text-ink">{child.agent_slug}</span>
                <span className="block text-xs text-lavender">{TRIGGER_LABEL[child.trigger]}</span>
              </span>
              <span className="flex items-center gap-2">
                <RunStatusBadge status={child.status} />
                <ArrowUpRight aria-hidden="true" className="size-4 text-ink-faint" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
