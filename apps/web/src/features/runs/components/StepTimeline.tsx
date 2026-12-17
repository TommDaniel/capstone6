import { useId, useState } from "react";
import type { RunStep } from "@colmeia/contracts";
import { AnimatePresence, m } from "motion/react";
import { ChevronDown } from "lucide-react";
import { formatDuration } from "@/lib/format";
import { HexCell } from "@/ui/HexCell";
import { JsonView } from "@/ui/JsonView";
import { cn } from "@/ui/cn";
import { TONE_TEXT } from "@/ui/tone";
import { STEP_META, hasTypedPayload, summarizeStep } from "../steps";
import { StepDetail } from "./steps/StepDetail";

interface StepTimelineProps {
  steps: RunStep[];
  live?: boolean;
}

/**
 * Linha do tempo do ledger: cada step é uma célula do favo, ligadas por um fio de cera.
 * A ordem vem de `seq` (o ledger é só de inserção, então `seq` é a verdade).
 */
export function StepTimeline({ steps, live = false }: StepTimelineProps) {
  const ordered = [...steps].sort((a, b) => a.seq - b.seq);
  // Quantos steps já existiam ao abrir a tela: esses entram em cascata curta; os que chegam
  // depois pelo SSE entram sozinhos, sem atraso (o olho acompanha o que acabou de acontecer).
  const [initialCount] = useState(ordered.length);
  const latest = ordered.at(-1);
  return (
    <>
      <ol aria-label="Linha do tempo dos steps" className="relative">
        {ordered.map((step, index) => (
          <StepItem
            key={step.seq}
            step={step}
            delay={index < initialCount ? Math.min(index, 12) * 0.03 : 0}
            isLast={index === ordered.length - 1}
            live={live && index === ordered.length - 1}
          />
        ))}
      </ol>
      {/* Leitor de tela ouve cada step novo enquanto o run está vivo, sem roubar o foco. */}
      <p aria-live="polite" className="sr-only">
        {live && latest && ordered.length > initialCount ? `Novo step #${latest.seq}: ${STEP_META[latest.kind].label}` : ""}
      </p>
    </>
  );
}

interface StepItemProps {
  step: RunStep;
  delay: number;
  isLast: boolean;
  live: boolean;
}

const EASE = [0.16, 1, 0.3, 1] as const;

function StepItem({ step, delay, isLast, live }: StepItemProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const meta = STEP_META[step.kind];
  const summary = summarizeStep(step);

  return (
    <m.li
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE, delay }}
      className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 pb-5 last:pb-0"
    >
      {!isLast ? <span aria-hidden="true" className="absolute top-8 bottom-0 left-[15px] w-px bg-line" /> : null}
      <div className="relative flex h-8 items-center justify-center">
        <HexCell tone={meta.tone} fill="soft" live={live} className="absolute h-[31px] w-[28px]" />
        <meta.icon aria-hidden="true" strokeWidth={2} className={cn("relative size-3.5", TONE_TEXT[meta.tone])} />
      </div>
      <div className="min-w-0 pt-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="font-mono text-2xs text-ink-faint tabular-nums">#{step.seq}</span>
          <h3 className={cn("text-sm font-semibold", TONE_TEXT[meta.tone])}>{meta.label}</h3>
          {step.duration_ms !== null ? <span className="font-mono text-2xs text-ink-faint tabular-nums">{formatDuration(step.duration_ms)}</span> : null}
        </div>
        {summary ? (
          <p className={cn("mt-1 text-sm break-words text-ink-muted", step.kind === "tool_call" && !hasTypedPayload(step) && "font-mono text-xs")}>{summary}</p>
        ) : null}
        <StepDetail step={step} />
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${open ? "Esconder" : "Ver"} payload do step ${step.seq}`}
          onClick={() => setOpen((value) => !value)}
          className="mt-1.5 inline-flex items-center gap-1 rounded-sm text-xs font-medium text-ink-faint transition-colors hover:text-ink"
        >
          <ChevronDown aria-hidden="true" className={cn("size-3.5 transition-transform duration-(--duration-base)", open && "rotate-180")} />
          {open ? "Esconder payload" : "Ver payload"}
        </button>
        <AnimatePresence initial={false}>
          {open ? (
            <m.div
              key="payload"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE }}
              className="overflow-hidden"
            >
              <JsonView id={panelId} value={step.payload} className="mt-2" />
            </m.div>
          ) : null}
        </AnimatePresence>
      </div>
    </m.li>
  );
}
