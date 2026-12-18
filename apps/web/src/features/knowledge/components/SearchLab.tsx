import { useId, useState, type FormEvent } from "react";
import type { KnowledgeHit } from "@colmeia/contracts";
import { FileText, ScanSearch, Search } from "lucide-react";
import { Button } from "@/ui/Button";
import { ErrorState } from "@/ui/ErrorState";
import { Highlighted } from "@/ui/Highlighted";
import { ScoreMeter } from "@/ui/ScoreMeter";
import { SegmentedControl } from "@/ui/SegmentedControl";
import { Skeleton } from "@/ui/Skeleton";
import { cn } from "@/ui/cn";
import { TOP_K_OPTIONS, type TopK } from "../hooks/useKnowledgeSearch";

export interface SearchResultState {
  hits: KnowledgeHit[] | undefined;
  loading: boolean;
  /** Busca nova em andamento com o resultado anterior na tela. */
  refreshing: boolean;
  error: Error | null;
  onRetry: () => void;
}

interface SearchLabProps {
  q: string;
  topK: TopK;
  onSearch: (q: string, topK: TopK) => void;
  result: SearchResultState;
  /** Títulos para sugerir consultas quando o campo está vazio. */
  suggestions: string[];
}

/**
 * Laboratório de busca (presentational): o mesmo `GET /api/knowledge/search` que a tool
 * `search_knowledge` usa. Serve para o developer ver, antes de rodar um agente, o que ele vai achar.
 */
export function SearchLab({ q, topK, onSearch, result, suggestions }: SearchLabProps) {
  return (
    <section aria-labelledby="lab-heading" className="rounded-lg border border-line bg-surface">
      <header className="border-b border-line-soft px-5 py-3.5">
        <h2 id="lab-heading" className="text-sm font-semibold tracking-wide text-ink">Laboratório de busca</h2>
        <p className="mt-0.5 text-xs text-ink-faint">Exatamente o que a tool <code className="font-mono">search_knowledge</code> devolveria ao agente.</p>
      </header>
      <div className="px-5 py-4">
        <SearchForm key={`${q}|${topK}`} q={q} topK={topK} onSearch={onSearch} />
        <div className="mt-5">
          <SearchResults q={q} result={result} suggestions={suggestions} onSuggest={(text) => onSearch(text, topK)} />
        </div>
      </div>
    </section>
  );
}

function SearchForm({ q, topK, onSearch }: { q: string; topK: TopK; onSearch: SearchLabProps["onSearch"] }) {
  const [text, setText] = useState(q);
  const [k, setK] = useState<TopK>(topK);
  const id = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    onSearch(text, k);
  }

  return (
    <form role="search" aria-label="Buscar na base" onSubmit={submit} className="flex flex-col gap-4 sm:flex-row sm:items-end">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <label htmlFor={id} className="text-xs font-medium text-ink-muted">Consulta</label>
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" strokeWidth={1.75} />
          <input
            id={id}
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Como faço deploy em produção?"
            autoComplete="off"
            className="field-control pl-9"
          />
        </div>
      </div>
      <SegmentedControl
        legend="Trechos (top-k)"
        name="top-k"
        value={String(k) as `${TopK}`}
        onChange={(value) => setK(Number(value) as TopK)}
        options={TOP_K_OPTIONS.map((option) => ({ value: String(option) as `${TopK}`, label: String(option) }))}
      />
      <Button type="submit" variant="primary" icon={<ScanSearch aria-hidden="true" className="size-4" strokeWidth={2} />}>
        Buscar
      </Button>
    </form>
  );
}

interface SearchResultsProps {
  q: string;
  result: SearchResultState;
  suggestions: string[];
  onSuggest: (text: string) => void;
}

function SearchResults({ q, result, suggestions, onSuggest }: SearchResultsProps) {
  if (!q) return <SearchIdle suggestions={suggestions} onSuggest={onSuggest} />;
  if (result.error) {
    return <ErrorState title="A busca falhou" message={result.error.message} onRetry={result.onRetry} />;
  }
  if (result.loading || !result.hits) return <HitsSkeleton />;
  return <HitList q={q} hits={result.hits} refreshing={result.refreshing} />;
}

function SearchIdle({ suggestions, onSuggest }: { suggestions: string[]; onSuggest: (text: string) => void }) {
  return (
    <div className="rounded-md border border-dashed border-line px-4 py-5 text-sm text-ink-muted">
      <p>Pergunte do jeito que um usuário perguntaria. A busca é por significado (embeddings), não por palavra exata.</p>
      {suggestions.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-ink-faint">Experimente:</span>
          {suggestions.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => onSuggest(text)}
              className="inline-flex h-7 max-w-64 items-center rounded-full border border-line bg-canvas px-3 text-xs text-ink-muted transition-colors duration-(--duration-fast) hover:border-honey/50 hover:text-ink"
            >
              <span className="truncate">{text}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function HitList({ q, hits, refreshing }: { q: string; hits: KnowledgeHit[]; refreshing: boolean }) {
  const summary = hits.length === 0 ? `Nenhum trecho para “${q}”` : `${hits.length} ${hits.length === 1 ? "trecho" : "trechos"} para “${q}”`;
  return (
    <div>
      <p role="status" className="mb-3 text-xs text-ink-faint">{summary}</p>
      {hits.length === 0 ? (
        <p className="rounded-md border border-dashed border-line px-4 py-5 text-sm text-ink-muted">
          Nada parecido na base. Tente outras palavras ou adicione um documento sobre o assunto.
        </p>
      ) : (
        <ol aria-label="Resultados da busca" aria-busy={refreshing} className={cn("flex flex-col gap-2 transition-opacity duration-(--duration-base)", refreshing && "opacity-60")}>
          {hits.map((hit, index) => (
            <HitCard key={hit.chunk_id} hit={hit} rank={index + 1} q={q} />
          ))}
        </ol>
      )}
    </div>
  );
}

function HitCard({ hit, rank, q }: { hit: KnowledgeHit; rank: number; q: string }) {
  return (
    <li className="rounded-md border border-line-soft bg-canvas/60 px-4 py-3">
      <div className="flex items-baseline gap-2.5">
        <span className="font-mono text-xs text-ink-faint tabular-nums">#{rank}</span>
        <h3 className="min-w-0 flex-1 text-sm font-semibold text-pretty text-ink">{hit.document}</h3>
        <span className="shrink-0 font-mono text-2xs text-ink-faint">trecho {hit.chunk_id}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
        <ScoreMeter value={hit.score} label={`Similaridade do resultado ${rank}`} />
        <p className="flex min-w-0 items-center gap-1 text-xs text-ink-muted">
          <FileText aria-hidden="true" className="size-3 shrink-0 text-ink-faint" strokeWidth={1.75} />
          <span className="sr-only">Fonte:</span>
          <span className="truncate font-mono">{hit.source}</span>
        </p>
      </div>
      <blockquote className="mt-2 text-sm leading-relaxed text-pretty whitespace-pre-line text-ink-muted">
        <Highlighted text={hit.excerpt} query={q} />
      </blockquote>
    </li>
  );
}

function HitsSkeleton() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-2">
      <span className="sr-only">Buscando trechos…</span>
      {[0, 1, 2].map((index) => (
        <Skeleton key={index} className="h-24" />
      ))}
    </div>
  );
}
