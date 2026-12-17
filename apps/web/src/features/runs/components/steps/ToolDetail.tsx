import type { StepPayloads } from "@colmeia/contracts";
import { CircleCheck, CircleX, Lock, Scissors } from "lucide-react";
import { Badge } from "@/ui/Badge";
import { JsonView } from "@/ui/JsonView";
import { formatToolCall } from "../../steps";
import { CodeLine } from "./parts";

/** `tool_call`: a chamada lida como função; tool sensível avisa que pede aprovação. */
export function ToolCallDetail({ payload }: { payload: StepPayloads["tool_call"] }) {
  return (
    <div className="mt-2 flex flex-col items-start gap-2">
      <CodeLine>{formatToolCall(payload.tool, payload.arguments)}</CodeLine>
      {payload.is_sensitive ? (
        <Badge tone="lavender" icon={<Lock aria-hidden="true" className="size-3" strokeWidth={2} />}>
          sensível · pede aprovação humana
        </Badge>
      ) : null}
    </div>
  );
}

function OutputPreview({ output }: { output: unknown }) {
  if (typeof output === "string") {
    return <CodeLine className="max-h-40 overflow-y-auto whitespace-pre-wrap">{output}</CodeLine>;
  }
  return <JsonView value={output} label="Saída da tool em JSON" className="max-h-48" />;
}

/** `tool_result`: ok/erro, se foi truncado (limite de tamanho do harness) e a saída. */
export function ToolResultDetail({ payload }: { payload: StepPayloads["tool_result"] }) {
  return (
    <div className="mt-2 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <code className="font-mono text-xs text-ink-muted">{payload.tool}</code>
        {payload.ok ? (
          <Badge tone="sage" icon={<CircleCheck aria-hidden="true" className="size-3" strokeWidth={2} />}>ok</Badge>
        ) : (
          <Badge tone="ember" icon={<CircleX aria-hidden="true" className="size-3" strokeWidth={2} />}>erro</Badge>
        )}
        {payload.truncated ? (
          <Badge tone="marigold" icon={<Scissors aria-hidden="true" className="size-3" strokeWidth={2} />} title="O harness cortou a saída no limite de tamanho">
            truncado
          </Badge>
        ) : null}
      </div>
      <OutputPreview output={payload.output} />
    </div>
  );
}
