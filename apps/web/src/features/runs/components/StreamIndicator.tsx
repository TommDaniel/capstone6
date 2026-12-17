import { cn } from "@/ui/cn";
import type { StreamState } from "../hooks/useRunStream";

const LABEL: Partial<Record<StreamState, string>> = {
  connecting: "Conectando ao vivo…",
  reconnecting: "Reconectando…",
  live: "Ao vivo",
  fallback: "Atualizando a cada 2 s",
};

/** Mostra de onde vêm os dados do run: SSE ao vivo, reconectando ou polling (fallback). */
export function StreamIndicator({ state }: { state: StreamState }) {
  const label = LABEL[state];
  if (!label) return null;
  const live = state === "live";
  return (
    <span role="status" className={cn("inline-flex items-center gap-2 text-xs font-medium", live ? "text-honey" : "text-ink-faint")}>
      <span className="relative flex size-2">
        {live ? <span aria-hidden="true" className="absolute inline-flex size-full animate-ping rounded-full bg-honey opacity-60 motion-reduce:hidden" /> : null}
        <span aria-hidden="true" className={cn("relative inline-flex size-2 rounded-full", live ? "bg-honey" : "bg-ink-faint")} />
      </span>
      {label}
    </span>
  );
}
