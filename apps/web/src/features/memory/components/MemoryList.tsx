import { useRef, useState } from "react";
import type { Memory } from "@colmeia/contracts";
import { PenLine, Trash2 } from "lucide-react";
import { Link } from "react-router";
import { formatDateTime, formatRelative, truncate } from "@/lib/format";
import { Button } from "@/ui/Button";
import { HexCell } from "@/ui/HexCell";
import { cn } from "@/ui/cn";

interface MemoryListProps {
  memories: Memory[];
  freshId?: number;
  /** Fato sendo apagado agora (desabilita os botões dele). */
  removingId?: number;
  onForget: (memory: Memory) => void;
}

/** Fatos lembrados (presentational). Cada fato diz de onde veio: um run (link) ou cadastro manual. */
export function MemoryList({ memories, freshId, removingId, onForget }: MemoryListProps) {
  return (
    <ul aria-label="Fatos lembrados" className="flex flex-col divide-y divide-line-soft">
      {memories.map((memory) => (
        <MemoryRow key={memory.id} memory={memory} fresh={memory.id === freshId} removing={memory.id === removingId} onForget={() => onForget(memory)} />
      ))}
    </ul>
  );
}

interface MemoryRowProps {
  memory: Memory;
  fresh: boolean;
  removing: boolean;
  onForget: () => void;
}

function MemoryRow({ memory, fresh, removing, onForget }: MemoryRowProps) {
  const [confirming, setConfirming] = useState(false);
  // Ao desistir, o foco volta para a lixeira (senão cairia no <body> quando a confirmação some).
  const restoreFocus = useRef(false);

  function cancel() {
    restoreFocus.current = true;
    setConfirming(false);
  }
  return (
    <li className={cn("-mx-2 grid grid-cols-[1rem_minmax(0,1fr)_auto] gap-x-3 px-2 py-3", fresh && "animate-fresh")}>
      <HexCell tone="sage" fill="soft" className="mt-0.5 h-[17px] w-[15px]" />
      <div className="min-w-0">
        <p className="text-sm leading-relaxed text-pretty break-words text-ink">{memory.content}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-faint">
          <MemoryOrigin runId={memory.source_run_id} />
          <span aria-hidden="true">·</span>
          <time dateTime={memory.created_at} title={formatDateTime(memory.created_at)}>{formatRelative(memory.created_at)}</time>
        </p>
        {confirming ? (
          <ConfirmForget
            disabled={removing}
            preview={truncate(memory.content, 40)}
            onConfirm={onForget}
            onCancel={cancel}
          />
        ) : null}
      </div>
      {confirming ? <span /> : (
        <button
          ref={(element) => {
            if (element && restoreFocus.current) {
              restoreFocus.current = false;
              element.focus();
            }
          }}
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`Esquecer: ${truncate(memory.content, 60)}`}
          className="-mt-1 grid size-8 place-items-center rounded-md text-ink-faint transition-colors duration-(--duration-fast) hover:bg-ember/10 hover:text-ember"
        >
          <Trash2 aria-hidden="true" className="size-4" strokeWidth={1.75} />
        </button>
      )}
    </li>
  );
}

function MemoryOrigin({ runId }: { runId: number | null }) {
  if (runId === null) {
    return (
      <span className="inline-flex items-center gap-1">
        <PenLine aria-hidden="true" className="size-3" strokeWidth={1.75} />
        cadastro manual
      </span>
    );
  }
  return (
    <Link to={`/runs/${runId}`} aria-label={`Abrir run de origem #${runId}`} className="text-honey underline-offset-4 hover:underline">
      do run <span className="font-mono">#{runId}</span>
    </Link>
  );
}

interface ConfirmForgetProps {
  disabled: boolean;
  preview: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Confirmação em linha (sem modal): apagar um fato é pequeno e fácil de refazer, então basta um
 * segundo clique. O foco vai para "Manter" (a opção segura) e Esc cancela.
 */
function ConfirmForget({ disabled, preview, onConfirm, onCancel }: ConfirmForgetProps) {
  return (
    <div
      role="group"
      aria-label={`Confirmar: esquecer “${preview}”`}
      onKeyDown={(event) => event.key === "Escape" && onCancel()}
      className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-ember/30 bg-ember/6 px-3 py-2"
    >
      <span className="mr-auto text-xs text-ink">O agente não vai mais lembrar disto.</span>
      <Button size="sm" variant="ghost" onClick={onCancel} autoFocus>Manter</Button>
      <Button size="sm" variant="danger" onClick={onConfirm} disabled={disabled}>
        {disabled ? "Esquecendo…" : "Esquecer"}
      </Button>
    </div>
  );
}
