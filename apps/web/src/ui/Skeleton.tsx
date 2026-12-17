import { cn } from "./cn";

/** Bloco de carregamento com brilho suave (desligado em reduced-motion pelo CSS global). */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-md bg-[linear-gradient(90deg,var(--c-surface-2)_0%,color-mix(in_oklch,var(--c-surface-2),var(--c-ink)_6%)_50%,var(--c-surface-2)_100%)] bg-[length:200%_100%] animate-shimmer",
        className,
      )}
    />
  );
}

/** Região de carregamento anunciada para leitores de tela. */
export function LoadingRegion({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
