import type { StepPayloads } from "@colmeia/contracts";
import { ModelName } from "@/features/agents/components/ModelName";
import { EFFORT_LABEL } from "@/features/agents/labels";
import { formatCost, formatNumber, truncate } from "@/lib/format";
import { formatToolCall } from "../../steps";
import { CodeLine, MarkdownQuote, Meta, MetaList } from "./parts";

const FINISH_LABEL: Record<string, string> = {
  stop: "terminou",
  tool_calls: "pediu tools",
  length: "cortado por tamanho",
  content_filter: "filtro de conteúdo",
  error: "erro",
};

/** `llm_call`: quem respondeu (modelo/provedor/effort), quanto custou e o que pediu. */
export function LlmCallDetail({ payload }: { payload: StepPayloads["llm_call"] }) {
  const toolCalls = payload.tool_calls ?? [];
  return (
    <>
      <MetaList label="Detalhes da chamada ao LLM">
        <Meta term="modelo"><ModelName id={payload.model} /></Meta>
        {payload.provider ? <Meta term="via">{payload.provider}</Meta> : null}
        {payload.effort ? <Meta term="effort">{EFFORT_LABEL[payload.effort]}</Meta> : null}
        <Meta term="tokens" mono>
          {formatNumber(payload.tokens_in)} → {formatNumber(payload.tokens_out)}
        </Meta>
        <Meta term="custo" mono>{formatCost(payload.cost_usd)}</Meta>
        <Meta term="fim">{FINISH_LABEL[payload.finish_reason] ?? payload.finish_reason}</Meta>
      </MetaList>
      {toolCalls.length > 0 ? (
        <div className="mt-2.5">
          <p className="text-xs text-ink-faint">Pediu {toolCalls.length === 1 ? "a tool" : `${toolCalls.length} tools`}:</p>
          <ul aria-label="Tools pedidas pelo LLM" className="mt-1 flex flex-col gap-1">
            {toolCalls.map((call) => (
              <li key={call.id}>
                <CodeLine>{formatToolCall(call.name, call.arguments)}</CodeLine>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {payload.content && toolCalls.length === 0 ? <MarkdownQuote className="text-ink-muted">{truncate(payload.content, 600)}</MarkdownQuote> : null}
    </>
  );
}
