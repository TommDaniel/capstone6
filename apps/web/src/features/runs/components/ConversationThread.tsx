import type { Run } from "@colmeia/contracts";
import { ArrowUpRight, History } from "lucide-react";
import { Link } from "react-router";
import { truncate } from "@/lib/format";
import { Markdown } from "@/ui/Markdown";
import { Skeleton } from "@/ui/Skeleton";
import { RunStatusBadge } from "./RunStatusBadge";

interface ConversationThreadProps {
  previousId: number;
  /** Run anterior (pode ainda estar carregando ou ter falhado: o link continua valendo). */
  previous: Run | undefined;
  loading: boolean;
  agentName: string;
}

/**
 * "Continua o run #N": a troca anterior (pedido → resposta) aparece em cima do pedido atual,
 * ligada por um fio, para a conversa encadeada ser lida de cima para baixo como um chat.
 * Se o anterior também continuava outro, um link leva mais para trás.
 */
export function ConversationThread({ previousId, previous, loading, agentName }: ConversationThreadProps) {
  return (
    <section aria-label="Conversa anterior" className="relative rounded-lg border border-dashed border-line bg-surface/60 px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <History aria-hidden="true" className="size-4 text-sage" strokeWidth={1.75} />
        <Link to={`/runs/${previousId}`} className="inline-flex items-center gap-1 text-sm font-semibold text-honey underline-offset-4 hover:underline">
          Continua o run <span className="font-mono">#{previousId}</span>
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
        {previous ? <RunStatusBadge status={previous.status} /> : null}
        {previous?.previous_run_id ? (
          <Link to={`/runs/${previous.previous_run_id}`} className="text-xs text-ink-faint underline-offset-4 hover:text-ink hover:underline">
            que continuava o <span className="font-mono">#{previous.previous_run_id}</span>
          </Link>
        ) : null}
      </div>
      <PreviousExchange previous={previous} loading={loading} agentName={agentName} />
      {/* fio que desce até o "Pedido" logo abaixo */}
      <span aria-hidden="true" className="absolute -bottom-4 left-[27px] h-4 w-px border-l border-dashed border-line" />
    </section>
  );
}

function PreviousExchange({ previous, loading, agentName }: { previous: Run | undefined; loading: boolean; agentName: string }) {
  if (loading) {
    return (
      <div aria-hidden="true" className="mt-3 flex flex-col gap-2 pl-7">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    );
  }
  if (!previous) return null;
  return (
    <dl className="mt-3 flex flex-col gap-2 border-l border-line pl-[18px] ml-[7px] text-sm">
      <div>
        <dt className="text-xs font-medium text-ink-faint">Você</dt>
        <dd className="mt-0.5 text-pretty text-ink-muted">{truncate(previous.input, 280)}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-ink-faint">{agentName}</dt>
        <dd className="mt-0.5 text-pretty text-ink-muted">
          {previous.output ? <Markdown variant="compact" className="max-w-none">{truncate(previous.output, 360)}</Markdown> : <em className="text-ink-faint">sem resposta</em>}
        </dd>
      </div>
    </dl>
  );
}
