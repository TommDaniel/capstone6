import type { ComponentType } from "react";
import type { RunStep, StepKind, StepPayloads } from "@colmeia/contracts";
import { hasTypedPayload } from "../../steps";
import { ApprovalStepDetail } from "./ApprovalStepDetail";
import { GuardrailDetail } from "./GuardrailDetail";
import { HandoffDetail } from "./HandoffDetail";
import { LlmCallDetail } from "./LlmCallDetail";
import { RoutingDetail } from "./RoutingDetail";
import { MemoryDetail, RetrievalDetail } from "./KnowledgeDetail";
import { ErrorDetail, InputDetail, OutputDetail } from "./TextDetail";
import { ToolCallDetail, ToolResultDetail } from "./ToolDetail";

type DetailRenderers = { [K in StepKind]: ComponentType<{ payload: StepPayloads[K] }> };

/**
 * Registro "kind → componente" (um mapa, não um `switch`): adicionar um tipo de step novo é
 * acrescentar uma linha, e o TypeScript obriga a cobrir todos os `StepKind` do contrato.
 */
const RENDERERS: DetailRenderers = {
  input: InputDetail,
  guardrail: GuardrailDetail,
  retrieval: RetrievalDetail,
  memory: MemoryDetail,
  llm_call: LlmCallDetail,
  tool_call: ToolCallDetail,
  tool_result: ToolResultDetail,
  routing: RoutingDetail,
  approval: ApprovalStepDetail,
  handoff: HandoffDetail,
  output: OutputDetail,
  error: ErrorDetail,
};

/** Detalhe específico do `kind`. O TS não correlaciona `kind` e `payload` num mapa, daí o cast único. */
export function StepDetail({ step }: { step: RunStep }) {
  if (!hasTypedPayload(step)) return null;
  const Detail = RENDERERS[step.kind] as ComponentType<{ payload: unknown }>;
  return <Detail payload={step.payload} />;
}
