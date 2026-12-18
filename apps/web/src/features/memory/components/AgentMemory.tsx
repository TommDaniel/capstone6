import type { Memory } from "@colmeia/contracts";
import { ApiError } from "@/lib/api";
import { SectionCard } from "@/ui/Card";
import { ErrorState } from "@/ui/ErrorState";
import { LoadingRegion, Skeleton } from "@/ui/Skeleton";
import { useCreateMemory, useDeleteMemory, useMemories } from "../hooks/useMemories";
import { MemoryForm } from "./MemoryForm";
import { MemoryList } from "./MemoryList";

function createErrors(error: Error | null): string[] | undefined {
  if (!error) return undefined;
  if (error instanceof ApiError && error.errors.content) return error.errors.content;
  return [error.message];
}

/**
 * Seção "Memória de longo prazo" do agente (container): busca os fatos, grava e apaga.
 * Memória hard = fatos que sobrevivem entre runs (a tool `remember_fact` grava; `recall` traz de volta).
 */
export function AgentMemory({ slug, agentName }: { slug: string; agentName: string }) {
  const query = useMemories(slug);
  const create = useCreateMemory(slug);
  const remove = useDeleteMemory(slug);
  const count = query.data?.length;

  async function add(content: string): Promise<boolean> {
    try {
      await create.mutateAsync(content);
      return true;
    } catch {
      return false; // o erro aparece no campo pelo `create.error`
    }
  }

  return (
    <SectionCard
      heading="Memória de longo prazo"
      aside={count !== undefined ? <span className="font-mono text-xs text-ink-faint tabular-nums">{count} {count === 1 ? "fato" : "fatos"}</span> : null}
    >
      <p className="mb-2 text-xs text-ink-faint">Fatos que entram no contexto de todo run deste agente.</p>
      <MemoryBody query={query} freshId={create.data?.id} removingId={remove.isPending ? remove.variables : undefined} onForget={(memory) => remove.mutate(memory.id)} />
      {remove.error ? <p role="alert" className="mt-2 text-xs text-ember">Não deu para esquecer o fato: {remove.error.message}</p> : null}
      <MemoryForm agentName={agentName} pending={create.isPending} serverErrors={createErrors(create.error)} onSubmit={add} />
    </SectionCard>
  );
}

interface MemoryBodyProps {
  query: ReturnType<typeof useMemories>;
  freshId?: number;
  removingId?: number;
  onForget: (memory: Memory) => void;
}

function MemoryBody({ query, freshId, removingId, onForget }: MemoryBodyProps) {
  if (query.isPending) {
    return (
      <LoadingRegion label="Carregando memória" className="flex flex-col gap-3 py-2">
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-3/4" />
      </LoadingRegion>
    );
  }
  if (query.isError) {
    return <ErrorState title="Não deu para carregar a memória" message={query.error.message} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  if (query.data.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-line px-4 py-4 text-sm text-ink-muted">
        Nenhum fato ainda. Agentes com a tool <code className="font-mono text-ink">remember_fact</code> guardam fatos durante os runs; você também pode cadastrar um abaixo.
      </p>
    );
  }
  return <MemoryList memories={query.data} freshId={freshId} removingId={removingId} onForget={onForget} />;
}
