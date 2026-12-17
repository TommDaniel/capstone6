import { CircleExclamationPoint, RotateCw } from "lucide-react";
import { Button } from "./Button";
import { cn } from "./cn";

interface ErrorStateProps {
  title: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}

/** Erro que diz o problema e a saída (tentar de novo). `role=alert` para ser anunciado. */
export function ErrorState({ title, message, onRetry, retrying = false, className }: ErrorStateProps) {
  return (
    <div role="alert" className={cn("flex flex-col items-start gap-4 rounded-lg border border-ember/35 bg-ember/8 p-5 sm:flex-row sm:items-center", className)}>
      <CircleExclamationPoint aria-hidden="true" className="size-6 shrink-0 text-ember" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-sm text-ink-muted">{message}</p>
      </div>
      {onRetry ? (
        <Button onClick={onRetry} disabled={retrying} icon={<RotateCw aria-hidden="true" className={cn("size-4", retrying && "animate-spin")} />}>
          {retrying ? "Tentando…" : "Tentar de novo"}
        </Button>
      ) : null}
    </div>
  );
}
