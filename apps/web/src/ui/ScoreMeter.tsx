import { cn } from "./cn";

interface ScoreMeterProps {
  /** Similaridade de cosseno 0..1. */
  value: number;
  label: string;
  className?: string;
}

/**
 * Similaridade de um trecho (RAG). Barra de sálvia (família "conhecimento", DESIGN.md §2) + o
 * número ao lado: a barra dá a comparação entre hits, o número dá o valor exato. É um `meter`.
 */
export function ScoreMeter({ value, label, className }: ScoreMeterProps) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% de similaridade`}
        className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2 ring-1 ring-line-soft ring-inset"
      >
        <div className="h-full rounded-full bg-sage transition-[width] duration-(--duration-base) ease-(--ease-out-expo)" style={{ width: `${percent}%` }} />
      </div>
      <span className="w-9 font-mono text-xs text-ink tabular-nums">{percent}%</span>
    </div>
  );
}
