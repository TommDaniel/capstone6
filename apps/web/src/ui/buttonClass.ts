import { cn } from "./cn";

export type Variant = "primary" | "secondary" | "ghost";
export type Size = "sm" | "md";

const VARIANT: Record<Variant, string> = {
  primary:
    "bg-honey-fill text-on-honey border-transparent hover:brightness-105 active:brightness-95 font-semibold",
  secondary: "bg-surface text-ink border-line hover:bg-surface-2 hover:border-ink-faint/50",
  ghost: "bg-transparent text-ink-muted border-transparent hover:bg-surface-2 hover:text-ink",
};

const SIZE: Record<Size, string> = {
  sm: "h-8 px-3 text-sm gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
};

/** Classes de botão reaproveitadas por links que parecem botão. */
export function buttonClass(variant: Variant = "secondary", size: Size = "md", className?: string): string {
  return cn(
    "inline-flex items-center justify-center rounded-md border transition-[background-color,border-color,color,filter] duration-(--duration-fast) ease-(--ease-out-expo)",
    "aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:hover:brightness-100 disabled:cursor-not-allowed disabled:opacity-45",
    VARIANT[variant],
    SIZE[size],
    className,
  );
}
