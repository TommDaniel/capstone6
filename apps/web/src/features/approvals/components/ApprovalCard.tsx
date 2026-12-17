import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Approval } from "@colmeia/contracts";
import { ArrowUpRight, Check, Hand, X } from "lucide-react";
import { Link } from "react-router";
import { formatRelative } from "@/lib/format";
import { Button } from "@/ui/Button";
import { HexCell } from "@/ui/HexCell";
import { JsonView } from "@/ui/JsonView";
import { cn } from "@/ui/cn";
import type { Decision } from "../api";

export interface ApprovalCardProps {
  approval: Approval;
  agentName?: string;
  onApprove: () => void;
  onDeny: (reason: string) => void;
  /** Qual decisão está sendo enviada agora (desabilita os botões). */
  pending?: Decision | null;
  error?: string | null;
  /** Dentro do próprio run o link "Run #N" é redundante. */
  showRunLink?: boolean;
  className?: string;
}

/**
 * Cartão de decisão humana (HITL, ADR 0005). Mostra exatamente o que a tool vai fazer (argumentos)
 * antes de alguém aprovar. "Negar" pede um motivo: ele volta para o LLM como resultado da tool e
 * fica no ledger, então precisa ser escrito por quem negou.
 */
export function ApprovalCard({ approval, agentName, onApprove, onDeny, pending = null, error, showRunLink = true, className }: ApprovalCardProps) {
  const [denying, setDenying] = useState(false);
  const titleId = useId();
  const busy = pending !== null;
  return (
    <article aria-labelledby={titleId} className={cn("min-w-0 rounded-lg border border-lavender/40 bg-surface", className)}>
      <header className="flex flex-wrap items-start gap-3 border-b border-line-soft px-5 py-4">
        <span className="relative grid size-9 shrink-0 place-items-center">
          <HexCell tone="lavender" fill="soft" live className="absolute h-[35px] w-[31px]" />
          <Hand aria-hidden="true" className="relative size-4 text-lavender" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="text-sm font-semibold text-ink">
            <code className="font-mono">{approval.tool_name}</code> quer rodar
          </h3>
          <p className="mt-0.5 text-xs text-ink-faint">
            pedido por <span className="font-medium text-ink-muted">{agentName ?? approval.agent_slug}</span> · {formatRelative(approval.created_at)}
          </p>
        </div>
        {showRunLink ? (
          <Link to={`/runs/${approval.run_id}`} className="inline-flex items-center gap-1 font-mono text-xs text-honey underline-offset-4 hover:underline">
            Run #{approval.run_id}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        ) : null}
      </header>
      <div className="px-5 py-4">
        <p className="mb-2 text-xs font-medium text-ink-faint">Argumentos exatos</p>
        <JsonView value={approval.arguments} label={`Argumentos de ${approval.tool_name}`} className="max-h-64" />
        {error ? (
          <p role="alert" className="mt-3 text-sm text-ember">
            {error}
          </p>
        ) : null}
      </div>
      <footer className="border-t border-line-soft px-5 py-3.5">
        {denying ? (
          <DenyForm busy={busy} onCancel={() => setDenying(false)} onConfirm={onDeny} />
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button onClick={() => setDenying(true)} disabled={busy} icon={<X aria-hidden="true" className="size-4" />}>
              Negar
            </Button>
            <Button variant="primary" onClick={onApprove} disabled={busy} icon={<Check aria-hidden="true" className="size-4" strokeWidth={2.25} />}>
              {pending === "approve" ? "Aprovando…" : "Aprovar"}
            </Button>
          </div>
        )}
      </footer>
    </article>
  );
}

interface DenyFormProps {
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

function DenyForm({ busy, onCancel, onConfirm }: DenyFormProps) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const fieldId = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const invalid = touched && reason.trim() === "";

  useEffect(() => ref.current?.focus(), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (reason.trim() !== "") onConfirm(reason.trim());
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5">
      <label htmlFor={fieldId} className="text-xs font-medium text-ink-muted">
        Motivo da negação <span className="text-ink-faint">(vai para o agente e fica no ledger)</span>
      </label>
      <textarea
        ref={ref}
        id={fieldId}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && onCancel()}
        rows={2}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${fieldId}-erro` : undefined}
        placeholder="Ex.: ticket duplicado, já existe o #128."
        className="field-control min-h-16 resize-y py-2"
      />
      {invalid ? (
        <p id={`${fieldId}-erro`} className="text-xs text-ember">
          Escreva o motivo para negar.
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
        <Button type="submit" variant="danger" disabled={busy}>
          {busy ? "Negando…" : "Confirmar negação"}
        </Button>
      </div>
    </form>
  );
}
