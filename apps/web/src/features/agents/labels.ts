import type { AgentRole, Effort, ProviderPrefs, RunMode } from "@colmeia/contracts";
import { Brain, Hammer, Search, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import type { Tone } from "@/ui/tone";

/** Vocabulário do domínio (docs/CONTEXTO.md §3) traduzido para a UI. */
export const ROLE_META: Record<AgentRole, { label: string; icon: LucideIcon; tone: Tone }> = {
  orchestrator: { label: "Orquestrador", icon: Brain, tone: "honey" },
  researcher: { label: "Pesquisador", icon: Search, tone: "sage" },
  operator: { label: "Operador", icon: Hammer, tone: "borage" },
  reviewer: { label: "Revisor", icon: ShieldCheck, tone: "lavender" },
  custom: { label: "Personalizado", icon: Sparkles, tone: "wax" },
};

export const MODE_LABEL: Record<RunMode, string> = {
  single_shot: "single-shot",
  loop: "loop",
};

export const EFFORT_LABEL: Record<Effort, string> = {
  none: "sem raciocínio",
  minimal: "mínimo",
  low: "baixo",
  medium: "médio",
  high: "alto",
  xhigh: "muito alto",
  max: "máximo",
};

/** Teto rígido de iterações do harness (docs/CONTEXTO.md §1). */
export const HARD_ITERATION_CAP = 12;

/**
 * Tools que mudam algo fora do sistema e exigem aprovação humana (HITL). A fonte da verdade é
 * `GET /api/tools` (`ToolInfo.is_sensitive`, via `useSensitiveTools`); esta lista é só o fallback
 * enquanto o catálogo carrega ou se a API não responder.
 */
export const DEFAULT_SENSITIVE_TOOLS: ReadonlySet<string> = new Set(["create_ticket"]);

const SORT_LABEL: Record<NonNullable<ProviderPrefs["sort"]>, string> = {
  price: "menor preço",
  throughput: "maior vazão",
  latency: "menor latência",
};

/** Resumo legível das preferências de provedor do OpenRouter. */
export function providerSummary(prefs: ProviderPrefs): string {
  const parts: string[] = [];
  if (prefs.order?.length) parts.push(`ordem: ${prefs.order.join(", ")}`);
  if (prefs.only?.length) parts.push(`só: ${prefs.only.join(", ")}`);
  if (prefs.ignore?.length) parts.push(`ignora: ${prefs.ignore.join(", ")}`);
  if (prefs.sort) parts.push(`prioriza ${SORT_LABEL[prefs.sort]}`);
  if (prefs.data_collection === "deny") parts.push("sem coleta de dados");
  return parts.length ? parts.join(" · ") : "padrão do OpenRouter";
}
