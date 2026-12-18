import type { StepPayloads } from "@colmeia/contracts";
import { Gauge } from "lucide-react";
import { MODE_LABEL } from "@/features/agents/labels";
import { truncate } from "@/lib/format";
import { Badge } from "@/ui/Badge";
import { limitLabel, TRIGGER_LABEL } from "../../status";
import { CodeLine, MarkdownQuote, Meta, MetaList, Quote } from "./parts";

export function InputDetail({ payload }: { payload: StepPayloads["input"] }) {
  return (
    <>
      <Quote>{truncate(payload.text, 600)}</Quote>
      <MetaList label="Detalhes da entrada">
        <Meta term="modo">{MODE_LABEL[payload.mode]}</Meta>
        <Meta term="gatilho">{TRIGGER_LABEL[payload.trigger]}</Meta>
      </MetaList>
    </>
  );
}

export function OutputDetail({ payload }: { payload: StepPayloads["output"] }) {
  return <MarkdownQuote>{truncate(payload.text, 800)}</MarkdownQuote>;
}

/** `error`: a mensagem e, se foi um limite do harness, qual limite. */
export function ErrorDetail({ payload }: { payload: StepPayloads["error"] }) {
  return (
    <div className="mt-2 flex flex-col items-start gap-2">
      {payload.limit ? (
        <Badge tone="marigold" icon={<Gauge aria-hidden="true" className="size-3" strokeWidth={2} />}>
          limite de {limitLabel(payload.limit)} atingido
        </Badge>
      ) : null}
      <CodeLine className="border-ember/30 whitespace-pre-wrap text-ember">{payload.message}</CodeLine>
    </div>
  );
}
