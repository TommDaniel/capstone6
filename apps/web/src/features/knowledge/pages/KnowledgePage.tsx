import { useState } from "react";
import type { KnowledgeDocument } from "@colmeia/contracts";
import { FilePlus, Library } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { Button } from "@/ui/Button";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorState } from "@/ui/ErrorState";
import { PageHeader } from "@/ui/PageHeader";
import { LoadingRegion, Skeleton } from "@/ui/Skeleton";
import { DeleteDocumentDialog } from "../components/DeleteDocumentDialog";
import { DocumentList } from "../components/DocumentList";
import { INGEST_FORM_ID, IngestForm } from "../components/IngestForm";
import { SearchLab } from "../components/SearchLab";
import { useDeleteDocument, useDocuments } from "../hooks/useDocuments";
import { useIngestForm } from "../hooks/useIngestForm";
import { useKnowledgeSearch, useSearchParamsQuery } from "../hooks/useKnowledgeSearch";

/**
 * Base de conhecimento (RAG): documentos, ingestão e laboratório de busca. No desktop o formulário
 * fica fixo à direita (o fluxo "colar → ver trechos → testar a busca" acontece sem rolar);
 * no mobile ele vem logo depois da lista.
 */
export function KnowledgePage() {
  const documents = useDocuments();
  const ingest = useIngestForm();
  const total = documents.data ? totals(documents.data) : null;
  return (
    <>
      <PageHeader
        title="Conhecimento"
        meta={total ? <span className="font-mono text-sm text-ink-faint tabular-nums">{total.docs}</span> : null}
        description="Documentos internos que o Pesquisador consulta (RAG). Cada documento vira trechos com embeddings gerados na própria API, sem custo por chamada."
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_1fr]">
        <DocumentsSection query={documents} freshId={ingest.ingested?.id} />
        <aside aria-label="Ingestão" className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <IngestForm form={ingest} />
        </aside>
        <SearchSection suggestions={documents.data?.slice(0, 3).map((doc) => doc.title) ?? []} />
      </div>
    </>
  );
}

function totals(docs: KnowledgeDocument[]) {
  return { docs: docs.length, chunks: docs.reduce((sum, doc) => sum + doc.chunks_count, 0) };
}

function focusIngestForm() {
  document.getElementById(INGEST_FORM_ID)?.querySelector<HTMLElement>("input, textarea")?.focus();
}

function DocumentsSection({ query, freshId }: { query: ReturnType<typeof useDocuments>; freshId?: number }) {
  const [target, setTarget] = useState<KnowledgeDocument | null>(null);
  const remove = useDeleteDocument();

  function close() {
    setTarget(null);
    remove.reset();
  }

  if (query.isPending) return <DocumentsSkeleton />;
  if (query.isError) {
    return <ErrorState title="Não deu para carregar os documentos" message={query.error.message} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  if (query.data.length === 0) {
    return (
      <EmptyState
        icon={<Library className="size-6" strokeWidth={1.75} aria-hidden="true" />}
        title="A base ainda está vazia"
        action={
          <Button onClick={focusIngestForm} icon={<FilePlus aria-hidden="true" className="size-4" strokeWidth={1.75} />}>
            Adicionar o primeiro documento
          </Button>
        }
      >
        Cole um manual, um runbook ou um README. Ele vira trechos que o Pesquisador encontra pelo significado e cita como fonte.
      </EmptyState>
    );
  }
  const { docs, chunks } = totals(query.data);
  return (
    <section aria-labelledby="docs-heading" className="rounded-lg border border-line bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-line-soft px-5 py-3.5">
        <h2 id="docs-heading" className="text-sm font-semibold tracking-wide text-ink">Documentos</h2>
        <span className="font-mono text-xs text-ink-faint tabular-nums">
          {formatNumber(docs)} {docs === 1 ? "documento" : "documentos"} · {formatNumber(chunks)} trechos
        </span>
      </header>
      <div className="px-5 py-2">
        <DocumentList documents={query.data} freshId={freshId} onDelete={setTarget} />
      </div>
      <DeleteDocumentDialog
        document={target}
        pending={remove.isPending}
        error={remove.error?.message ?? null}
        onClose={close}
        onConfirm={() => target && remove.mutate(target.id, { onSuccess: close })}
      />
    </section>
  );
}

function SearchSection({ suggestions }: { suggestions: string[] }) {
  const { q, topK, submit } = useSearchParamsQuery();
  const search = useKnowledgeSearch(q, topK);
  return (
    <SearchLab
      q={q}
      topK={topK}
      onSearch={submit}
      suggestions={suggestions}
      result={{
        hits: search.data,
        loading: search.isPending && search.fetchStatus !== "idle",
        refreshing: search.isPlaceholderData && search.isFetching,
        error: search.error,
        onRetry: () => void search.refetch(),
      }}
    />
  );
}

function DocumentsSkeleton() {
  return (
    <LoadingRegion label="Carregando documentos" className="rounded-lg border border-line bg-surface p-5">
      <Skeleton className="h-4 w-28" />
      {[0, 1, 2].map((index) => (
        <div key={index} className="mt-5 flex items-center gap-3">
          <Skeleton className="h-11 w-10" />
          <div className="flex-1">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
        </div>
      ))}
    </LoadingRegion>
  );
}
