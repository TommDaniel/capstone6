import type { RunStep, StepKind } from "@colmeia/contracts";
import {
  ArrowRightLeft,
  BookOpen,
  Brain,
  CircleExclamationPoint,
  Flag,
  Hand,
  LogIn,
  MemoryStick,
  Route,
  ShieldCheck,
  Wrench,
  PackageCheck,
  type LucideIcon,
} from "lucide-react";
import { truncate } from "@/lib/format";
import type { Tone } from "@/ui/tone";

/**
 * Cada tipo de step pertence a uma família de cor (DESIGN.md §2):
 * mel = pensar, lavanda = controle, sálvia = conhecimento, borragem = ação, cera = entrada/saída.
 */
export const STEP_META: Record<StepKind, { label: string; icon: LucideIcon; tone: Tone }> = {
  input: { label: "Entrada", icon: LogIn, tone: "wax" },
  guardrail: { label: "Guardrail", icon: ShieldCheck, tone: "lavender" },
  retrieval: { label: "Busca (RAG)", icon: BookOpen, tone: "sage" },
  memory: { label: "Memória", icon: MemoryStick, tone: "sage" },
  llm_call: { label: "Chamada ao LLM", icon: Brain, tone: "honey" },
  tool_call: { label: "Chamada de tool", icon: Wrench, tone: "borage" },
  tool_result: { label: "Resultado da tool", icon: PackageCheck, tone: "borage" },
  routing: { label: "Roteamento", icon: Route, tone: "honey" },
  approval: { label: "Aprovação humana", icon: Hand, tone: "lavender" },
  handoff: { label: "Handoff", icon: ArrowRightLeft, tone: "honey" },
  output: { label: "Saída", icon: Flag, tone: "wax" },
  error: { label: "Erro", icon: CircleExclamationPoint, tone: "ember" },
};

/** Campos do payload que melhor resumem um step, em ordem de preferência. */
const SUMMARY_KEYS = ["summary", "message", "reason", "error", "tool", "name", "query", "decision", "model", "text", "content", "output", "input"];

function formatArgValue(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** `calculator(expression: 1200 / 150)`: a chamada de tool lida como uma chamada de função. */
export function formatToolCall(tool: string, args: unknown): string {
  if (typeof args !== "object" || args === null) return `${tool}()`;
  const parts = Object.entries(args as Record<string, unknown>).map(([key, value]) => `${key}: ${formatArgValue(value)}`);
  return `${tool}(${parts.join(", ")})`;
}

function firstText(payload: Record<string, unknown>): string {
  for (const key of SUMMARY_KEYS) {
    const value = payload[key];
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return "";
}

/** Linha curta para a linha do tempo. O payload completo fica no JSON expansível. */
export function summarizeStep(step: Pick<RunStep, "payload"> & Partial<Pick<RunStep, "kind">>, max = 160): string {
  const { payload } = step;
  if (typeof payload.summary === "string" && payload.summary.trim() !== "") return truncate(payload.summary.trim(), max);
  if (step.kind === "tool_call" && typeof payload.tool === "string") {
    return truncate(formatToolCall(payload.tool, payload.arguments), max);
  }
  return truncate(firstText(payload), max);
}

/** Payload tipado da fase 2: todo payload do contrato tem `summary`. Steps antigos caem no resumo genérico. */
export function hasTypedPayload(step: Pick<RunStep, "payload">): boolean {
  return typeof step.payload.summary === "string";
}
