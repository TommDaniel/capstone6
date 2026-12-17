import { HexCell } from "./HexCell";
import { cn } from "./cn";
import type { Tone } from "./tone";

interface CombMeterProps {
  value: number;
  max: number;
  label: string;
  tone?: Tone;
  live?: boolean;
  className?: string;
  cellClassName?: string;
}

/**
 * Medidor de favo (movimento-assinatura, DESIGN.md §1): `max` células, `value` preenchidas.
 * Usado para iterações de um run contra o limite do agente. É um `meter` de verdade para leitores
 * de tela, não só desenho.
 */
export function CombMeter({ value, max, label, tone = "honey", live = false, className, cellClassName }: CombMeterProps) {
  const safeMax = Math.max(1, max);
  const filled = Math.min(Math.max(0, value), safeMax);
  const cells = Array.from({ length: safeMax }, (_, index) => index);

  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={filled}
      aria-valuetext={`${filled} de ${safeMax}`}
      className={cn("flex items-center gap-[2px]", className)}
    >
      {cells.map((index) => (
        <HexCell
          key={index}
          tone={tone}
          fill={index < filled ? "solid" : "empty"}
          live={live && index === filled - 1}
          className={cn("h-[15px] w-[13px]", cellClassName)}
        />
      ))}
    </div>
  );
}
