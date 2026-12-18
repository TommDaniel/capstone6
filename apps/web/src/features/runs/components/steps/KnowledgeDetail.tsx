import type { StepPayloads } from "@colmeia/contracts";
import { BookmarkPlus, History, MessagesSquare, Search, type LucideIcon } from "lucide-react";
import { truncate } from "@/lib/format";
import { Badge } from "@/ui/Badge";
import { HexCell } from "@/ui/HexCell";
import { Highlighted } from "@/ui/Highlighted";
import { ScoreMeter } from "@/ui/ScoreMeter";

type RetrievalHit = StepPayloads["retrieval"]["hits"][number];

/**
 * `retrieval` (RAG): a consulta que o agente fez e cada trecho que voltou, com a similaridade como
 * barra + número e os termos da consulta destacados no trecho. Mesma leitura do laboratório de busca.
 */
export function RetrievalDetail({ payload }: { payload: StepPayloads["retrieval"] }) {
  const hits = payload.hits ?? [];
  return (
    <div className="mt-2 flex flex-col gap-2">
      <p className="flex min-w-0 items-start gap-1.5 text-xs text-ink-faint">
        <Search aria-hidden="true" className="mt-px size-3.5 shrink-0" strokeWidth={1.75} />
        <span className="sr-only">Consulta:</span>
        <q className="min-w-0 break-words text-ink-muted">{payload.query}</q>
      </p>
      {hits.length === 0 ? (
        <p className="text-xs text-ink-faint">Nenhum trecho passou do limiar de similaridade.</p>
      ) : (
        <ol aria-label="Trechos encontrados" className="flex flex-col gap-1.5">
          {hits.map((hit, index) => (
            <RetrievalHitRow key={`${hit.chunk_id}-${index}`} hit={hit} rank={index + 1} query={payload.query} />
          ))}
        </ol>
      )}
    </div>
  );
}

function RetrievalHitRow({ hit, rank, query }: { hit: RetrievalHit; rank: number; query: string }) {
  return (
    <li className="rounded-sm border border-line-soft bg-canvas/50 px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="min-w-0 flex-1 basis-40 text-xs font-semibold text-pretty text-ink">{hit.document}</span>
        <ScoreMeter value={hit.score} label={`Similaridade do trecho ${rank}`} />
        <span className="font-mono text-2xs text-ink-faint">trecho {hit.chunk_id}</span>
      </div>
      <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-ink-muted">
        <Highlighted text={hit.excerpt} query={query} />
      </p>
    </li>
  );
}

type MemoryOperation = StepPayloads["memory"]["operation"];

const MEMORY_META: Record<MemoryOperation, { label: string; hint: string; icon: LucideIcon; itemsLabel: string }> = {
  recall: { label: "lembrou", hint: "fatos de longo prazo trazidos para o contexto", icon: History, itemsLabel: "Fatos lembrados" },
  remember: { label: "guardou", hint: "fato gravado na memória de longo prazo", icon: BookmarkPlus, itemsLabel: "Fatos guardados" },
  soft_window: { label: "janela da conversa", hint: "trocas anteriores enviadas junto ao pedido", icon: MessagesSquare, itemsLabel: "Trocas anteriores" },
};

const MAX_ITEMS = 6;

/** `memory`: qual operação (lembrar, guardar, janela da conversa) e os itens envolvidos. */
export function MemoryDetail({ payload }: { payload: StepPayloads["memory"] }) {
  const meta = MEMORY_META[payload.operation] ?? MEMORY_META.recall;
  const items = payload.items ?? [];
  const shown = items.slice(0, MAX_ITEMS);
  return (
    <div className="mt-2 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <Badge tone="sage" icon={<meta.icon aria-hidden="true" className="size-3" strokeWidth={2} />}>{meta.label}</Badge>
        <span className="text-xs text-ink-faint">{meta.hint}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-ink-faint">Nenhum item.</p>
      ) : (
        <MemoryItems items={shown} label={meta.itemsLabel} ordered={payload.operation === "soft_window"} />
      )}
      {items.length > MAX_ITEMS ? <p className="text-xs text-ink-faint">e mais {items.length - MAX_ITEMS} no payload</p> : null}
    </div>
  );
}

/** Janela da conversa é ordenada (mais antiga primeiro); fatos não. */
function MemoryItems({ items, label, ordered }: { items: string[]; label: string; ordered: boolean }) {
  const List = ordered ? "ol" : "ul";
  return (
    <List aria-label={label} className="flex flex-col gap-1">
      {items.map((item, index) => (
        <li key={`${index}-${item}`} className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted">
          {ordered ? (
            <span className="mt-px w-4 shrink-0 text-right font-mono text-2xs text-ink-faint tabular-nums">{index + 1}</span>
          ) : (
            <HexCell tone="sage" fill="soft" className="mt-[3px] h-[11px] w-[10px]" />
          )}
          <span className="min-w-0 break-words">{truncate(item, 400)}</span>
        </li>
      ))}
    </List>
  );
}
