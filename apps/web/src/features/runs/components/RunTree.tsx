import type { Run, RunWithSteps } from "@colmeia/contracts";
import { ArrowUp, ArrowUpRight, CornerDownRight } from "lucide-react";
import { Link } from "react-router";
import { SectionCard } from "@/ui/Card";
import { HexCell } from "@/ui/HexCell";
import { STATUS_META, TRIGGER_LABEL } from "../status";
import { RunStatusBadge } from "./RunStatusBadge";

/**
 * A "árvore" do pedido: de onde este run veio (pai) e o que ele gerou (handoffs do Maestro e o
 * Revisor em cadeia). Um pedido do usuário pode virar 3 runs; aqui eles aparecem juntos.
 */
export function RunTree({ run }: { run: RunWithSteps }) {
  if (!run.parent_run_id && run.children.length === 0) return null;
  const meta = STATUS_META[run.status];
  return (
    <SectionCard heading="Árvore do pedido" aside={<span className="font-mono text-xs text-ink-faint tabular-nums">{run.children.length + 1 + (run.parent_run_id ? 1 : 0)} runs</span>}>
      {run.parent_run_id ? (
        <Link
          to={`/runs/${run.parent_run_id}`}
          className="mb-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-ink-muted transition-colors hover:bg-surface-2/60 hover:text-ink"
        >
          <ArrowUp aria-hidden="true" className="size-4 text-ink-faint" />
          Veio do run <span className="font-mono text-honey">#{run.parent_run_id}</span>
        </Link>
      ) : null}
      <div className="flex items-center gap-2.5 rounded-md border border-honey/35 bg-honey/6 px-3 py-2.5 text-sm">
        <HexCell tone={meta.tone} live={meta.active} className="h-[17px] w-[15px]" />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-mono text-ink-faint">#{run.id}</span> <span className="font-semibold text-ink">{run.agent_slug}</span>
          <span className="sr-only"> (este run)</span>
        </span>
        <span aria-hidden="true" className="text-2xs text-ink-faint">este run</span>
      </div>
      {run.children.length > 0 ? (
        <ul aria-label="Runs filhos" className="mt-1 flex flex-col gap-1 border-l border-line pl-3 ml-[18px]">
          {run.children.map((child) => (
            <ChildRow key={child.id} child={child} />
          ))}
        </ul>
      ) : null}
    </SectionCard>
  );
}

function ChildRow({ child }: { child: Run }) {
  return (
    <li>
      <Link
        to={`/runs/${child.id}`}
        className="mt-1 flex items-start gap-2 rounded-md border border-line-soft px-3 py-2.5 text-sm transition-colors hover:border-honey/40 hover:bg-surface-2/60"
      >
        <CornerDownRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-faint" />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-baseline gap-1.5">
            <span className="font-mono text-ink-faint">#{child.id}</span>
            <span className="truncate font-medium text-ink">{child.agent_slug}</span>
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <RunStatusBadge status={child.status} />
            <span className="text-xs text-lavender">{TRIGGER_LABEL[child.trigger]}</span>
          </span>
        </span>
        <ArrowUpRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-faint" />
      </Link>
    </li>
  );
}
