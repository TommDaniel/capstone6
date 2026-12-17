import { cn } from "@/ui/cn";

/**
 * Contador de aprovações pendentes na navegação. O número é visual; o leitor de tela ouve
 * "2 pendentes" junto do nome do link. Some quando é zero (ou se a API estiver fora).
 */
export function NavCount({ count, compact = false }: { count: number; compact?: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "inline-grid min-w-5 place-items-center rounded-full bg-lavender px-1.5 font-mono text-2xs leading-5 font-semibold text-canvas tabular-nums",
        compact && "absolute top-2 left-1/2 ml-1 h-[18px] min-w-[18px] px-1 leading-[18px]",
      )}
    >
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{` (${count} ${count === 1 ? "pendente" : "pendentes"})`}</span>
    </span>
  );
}
