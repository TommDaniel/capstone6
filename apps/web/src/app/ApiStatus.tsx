import { cn } from "@/ui/cn";
import { API_URL } from "@/lib/config";
import type { ApiHealth } from "./useApiHealth";

const LABEL: Record<ApiHealth, string> = {
  checking: "Verificando API",
  online: "API on-line",
  offline: "API fora do ar",
};

const DOT: Record<ApiHealth, string> = {
  checking: "bg-ink-faint",
  online: "bg-sage",
  offline: "bg-ember",
};

/** Selo de status da API (presentational). `role=status` anuncia mudanças sem roubar o foco. */
export function ApiStatus({ health }: { health: ApiHealth }) {
  return (
    <div
      role="status"
      aria-live="polite"
      title={`${LABEL[health]} · ${API_URL}`}
      className="inline-flex h-8 items-center gap-2 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink-muted"
    >
      <span className="relative flex size-2">
        {health === "online" ? (
          <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-full bg-sage opacity-50 [animation-duration:2.4s]" />
        ) : null}
        <span aria-hidden="true" className={cn("relative size-2 rounded-full", DOT[health])} />
      </span>
      <span>{LABEL[health]}</span>
      <span className="hidden font-mono text-2xs text-ink-faint md:inline">{API_URL.replace(/^https?:\/\//, "")}</span>
    </div>
  );
}
