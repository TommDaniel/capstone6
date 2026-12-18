import type { StepPayloads } from "@colmeia/contracts";
import { Check, CornerDownRight } from "lucide-react";
import { Link } from "react-router";
import { formatCost } from "@/lib/format";
import { Badge } from "@/ui/Badge";
import { cn } from "@/ui/cn";
import { TONE_CHIP } from "@/ui/tone";

const ROUTER_LABEL: Record<StepPayloads["routing"]["router"], string> = {
  jev: "JEV",
  llm: "LLM do Maestro",
  scripted: "roteirizado",
};

/** Barra de confiança do JEV (0..1). É um `meter` de verdade, com o número em texto ao lado. */
export function ConfidenceBar({ value }: { value: number }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className="flex items-center gap-2.5">
      <div
        role="meter"
        aria-label="Confiança do roteador"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%`}
        className="h-1.5 w-32 overflow-hidden rounded-full bg-surface-2"
      >
        <div className="h-full rounded-full bg-honey" style={{ width: `${percent}%` }} />
      </div>
      <span className="font-mono text-xs text-ink tabular-nums">{percent}%</span>
    </div>
  );
}

/** `routing`: qual roteador decidiu (JEV × LLM), quem foi escolhido, com que confiança e as opções. */
export function RoutingDetail({ payload }: { payload: StepPayloads["routing"] }) {
  const options = payload.options ?? [];
  return (
    <div className="mt-2 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <Badge tone={payload.router === "jev" ? "honey" : "wax"}>{ROUTER_LABEL[payload.router]}</Badge>
        <span className="text-ink-faint">
          escolheu{" "}
          <Link to={`/agentes/${payload.chosen}`} className="font-semibold text-honey underline-offset-4 hover:underline">
            {payload.chosen}
          </Link>
        </span>
        {payload.confidence !== null ? <ConfidenceBar value={payload.confidence} /> : null}
        {payload.cost_usd > 0 ? (
          <span className="font-mono text-ink-faint tabular-nums">decisão {formatCost(payload.cost_usd)}</span>
        ) : null}
      </div>
      {options.length > 0 ? (
        <ul aria-label="Opções do roteador" className="flex flex-wrap gap-1.5">
          {options.map((option) => (
            <li
              key={option}
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-sm border px-2 font-mono text-2xs",
                option === payload.chosen ? TONE_CHIP.honey : "border-line text-ink-faint",
              )}
            >
              {option === payload.chosen ? <Check aria-hidden="true" className="size-3" strokeWidth={2.25} /> : null}
              {option}
              {option === payload.chosen ? <span className="sr-only"> (escolhido)</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {payload.fallback_reason ? (
        <p className="flex items-start gap-1.5 text-xs text-marigold">
          <CornerDownRight aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          Caiu para o LLM: {payload.fallback_reason}
        </p>
      ) : null}
    </div>
  );
}
