import type { RunStatus, RunTrigger } from "@colmeia/contracts";
import { Ban, CircleCheck, CircleDashed, CircleSlash, CircleX, Gauge, Hand, LoaderCircle, type LucideIcon } from "lucide-react";
import type { Tone } from "@/ui/tone";

export interface StatusMeta {
  label: string;
  tone: Tone;
  icon: LucideIcon;
  /** Run ainda pode mudar (vale a pena atualizar a tela). */
  active: boolean;
}

export const STATUS_META: Record<RunStatus, StatusMeta> = {
  queued: { label: "Na fila", tone: "wax", icon: CircleDashed, active: true },
  running: { label: "Executando", tone: "honey", icon: LoaderCircle, active: true },
  awaiting_approval: { label: "Aguardando aprovação", tone: "lavender", icon: Hand, active: true },
  succeeded: { label: "Concluído", tone: "sage", icon: CircleCheck, active: false },
  failed: { label: "Falhou", tone: "ember", icon: CircleX, active: false },
  blocked: { label: "Bloqueado", tone: "ember", icon: Ban, active: false },
  limit_reached: { label: "Limite atingido", tone: "marigold", icon: Gauge, active: false },
  cancelled: { label: "Cancelado", tone: "faint", icon: CircleSlash, active: false },
};

export const RUN_STATUSES = Object.keys(STATUS_META) as RunStatus[];

export function isRunStatus(value: string | null): value is RunStatus {
  return value !== null && value in STATUS_META;
}

export function isActiveStatus(status: RunStatus | undefined): boolean {
  return status !== undefined && STATUS_META[status].active;
}

export const TRIGGER_LABEL: Record<RunTrigger, string> = {
  manual: "manual",
  handoff: "handoff (delegado)",
  chain: "em cadeia",
};

const LIMIT_LABEL: Record<string, string> = {
  iterations: "iterações",
  tokens: "tokens",
  time: "tempo",
  tool_calls: "chamadas de tool",
};

export function limitLabel(limit: string): string {
  return LIMIT_LABEL[limit] ?? limit;
}
