import type { StepPayloads } from "@colmeia/contracts";
import { Gauge } from "lucide-react";
import { MODE_LABEL } from "@/features/agents/labels";
import { truncate } from "@/lib/format";
import { Badge } from "@/ui/Badge";
import { limitLabel, TRIGGER_LABEL } from "../../status";
import { CodeLine, Meta, MetaList, Quote } from "./parts";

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
  return <Quote>{truncate(payload.text, 800)}</Quote>;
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

export function RetrievalDetail({ payload }: { payload: StepPayloads["retrieval"] }) {
  const hits = payload.hits ?? [];
  return (
    <>
      <MetaList label="Detalhes da busca">
        <Meta term="consulta">{payload.query}</Meta>
        <Meta term="trechos" mono>{hits.length}</Meta>
      </MetaList>
      {hits.length > 0 ? (
        <ol aria-label="Trechos encontrados" className="mt-2 flex flex-col gap-1.5">
          {hits.map((hit) => (
            <li key={hit.chunk_id} className="rounded-sm border border-line-soft px-2.5 py-1.5 text-xs">
              <span className="font-medium text-ink">{hit.document}</span>{" "}
              <span className="font-mono text-sage tabular-nums">{Math.round(hit.score * 100)}%</span>
              <p className="mt-0.5 line-clamp-2 text-ink-muted">{hit.excerpt}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

const MEMORY_LABEL: Record<StepPayloads["memory"]["operation"], string> = {
  recall: "lembrou",
  remember: "guardou",
  soft_window: "janela da conversa",
};

export function MemoryDetail({ payload }: { payload: StepPayloads["memory"] }) {
  const items = payload.items ?? [];
  return (
    <>
      <MetaList label="Detalhes da memória">
        <Meta term="operação">{MEMORY_LABEL[payload.operation]}</Meta>
        <Meta term="itens" mono>{items.length}</Meta>
      </MetaList>
      {items.length > 0 ? (
        <ul aria-label="Itens de memória" className="mt-1.5 list-disc pl-5 text-xs text-ink-muted marker:text-sage">
          {items.slice(0, 5).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
