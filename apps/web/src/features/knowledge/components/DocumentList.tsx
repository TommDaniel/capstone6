import type { KnowledgeDocument } from "@colmeia/contracts";
import { ExternalLink, FileText, Trash2 } from "lucide-react";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { HexCell } from "@/ui/HexCell";
import { cn } from "@/ui/cn";
import { isUrl } from "../form";

interface DocumentListProps {
  documents: KnowledgeDocument[];
  /** Documento recém-ingerido: ganha um realce de mel por um instante. */
  freshId?: number;
  onDelete: (document: KnowledgeDocument) => void;
}

/**
 * Documentos da base. A célula de favo à esquerda carrega o número de trechos (o hexágono sempre
 * carrega um dado, DESIGN.md §1): é em trechos que o documento existe para a busca.
 */
export function DocumentList({ documents, freshId, onDelete }: DocumentListProps) {
  return (
    <ul aria-label="Documentos" className="flex flex-col divide-y divide-line-soft">
      {documents.map((doc) => (
        <DocumentRow key={doc.id} doc={doc} fresh={doc.id === freshId} onDelete={() => onDelete(doc)} />
      ))}
    </ul>
  );
}

function DocumentRow({ doc, fresh, onDelete }: { doc: KnowledgeDocument; fresh: boolean; onDelete: () => void }) {
  const headingId = `doc-${doc.id}`;
  return (
    <li
      aria-labelledby={headingId}
      className={cn(
        "-mx-2 grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 px-2 py-3",
        fresh && "animate-fresh",
      )}
    >
      <ChunkCell count={doc.chunks_count} />
      <div className="min-w-0">
        <div className="flex min-w-0 items-baseline gap-2">
          <h3 id={headingId} className="truncate text-sm font-semibold text-ink" title={doc.title}>{doc.title}</h3>
          {fresh ? <span className="shrink-0 rounded-sm border border-honey/35 px-1.5 text-2xs font-medium text-honey">novo</span> : null}
        </div>
        <SourceLine source={doc.source} />
        <p className="mt-1 text-xs text-ink-faint">
          <span className="font-mono tabular-nums">{formatNumber(doc.chars)}</span> caracteres ·{" "}
          <time dateTime={doc.created_at} title={formatDateTime(doc.created_at)}>{formatRelative(doc.created_at)}</time>
        </p>
      </div>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Excluir ${doc.title}`}
        className="grid size-9 place-items-center rounded-md text-ink-faint transition-colors duration-(--duration-fast) hover:bg-ember/10 hover:text-ember"
      >
        <Trash2 aria-hidden="true" className="size-4" strokeWidth={1.75} />
      </button>
    </li>
  );
}

function ChunkCell({ count }: { count: number }) {
  const label = `${count} ${count === 1 ? "trecho" : "trechos"}`;
  return (
    <div className="relative grid h-[44px] w-10 place-items-center" title={label}>
      <HexCell tone="sage" fill="soft" className="absolute inset-0 h-full w-full" />
      <span className="relative font-mono text-xs font-semibold text-ink tabular-nums">{count}</span>
      <span className="sr-only">{label}</span>
    </div>
  );
}

function SourceLine({ source }: { source: string }) {
  if (isUrl(source)) {
    return (
      <a
        href={source}
        target="_blank"
        rel="noreferrer noopener"
        className="mt-0.5 inline-flex max-w-full items-center gap-1 font-mono text-xs text-honey underline-offset-4 hover:underline"
      >
        <span className="truncate">{source}</span>
        <ExternalLink aria-hidden="true" className="size-3 shrink-0" />
        <span className="sr-only">(abre em nova aba)</span>
      </a>
    );
  }
  return (
    <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-ink-muted">
      <FileText aria-hidden="true" className="size-3 shrink-0 text-ink-faint" strokeWidth={1.75} />
      <span className="sr-only">Fonte:</span>
      <span className="truncate font-mono">{source}</span>
    </p>
  );
}
