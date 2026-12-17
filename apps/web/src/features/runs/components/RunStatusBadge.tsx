import type { RunStatus } from "@colmeia/contracts";
import { Badge } from "@/ui/Badge";
import { cn } from "@/ui/cn";
import { STATUS_META } from "../status";

export function RunStatusBadge({ status, className }: { status: RunStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <Badge
      tone={meta.tone}
      className={cn(status === "cancelled" && "line-through decoration-ink-faint/60", className)}
      icon={<meta.icon aria-hidden="true" strokeWidth={2} className={cn("size-3.5", status === "running" && "animate-spin [animation-duration:2.2s]")} />}
    >
      {meta.label}
    </Badge>
  );
}
