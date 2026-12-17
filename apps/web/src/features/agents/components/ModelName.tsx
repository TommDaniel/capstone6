import { splitModelId } from "@/lib/format";
import { cn } from "@/ui/cn";

/** Modelo do OpenRouter em duas partes: provedor (apagado) / nome (destaque). */
export function ModelName({ id, className }: { id: string; className?: string }) {
  const { provider, name } = splitModelId(id);
  return (
    <span className={cn("min-w-0 truncate font-mono text-xs", className)} title={id}>
      {provider ? <span className="text-ink-faint">{provider}/</span> : null}
      <span className="text-ink">{name}</span>
    </span>
  );
}
