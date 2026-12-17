import type { ReactNode } from "react";
import { cn } from "./cn";
import { TONE_CHIP, type Tone } from "./tone";

interface BadgeProps {
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  title?: string;
}

/** Selo com ícone + rótulo: estado nunca depende só de cor (DESIGN.md §2). */
export function Badge({ tone = "faint", icon, children, className, title }: BadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap",
        TONE_CHIP[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
