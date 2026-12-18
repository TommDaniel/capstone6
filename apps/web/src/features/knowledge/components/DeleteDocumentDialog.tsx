import type { KnowledgeDocument } from "@colmeia/contracts";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";

interface DeleteDocumentDialogProps {
  document: KnowledgeDocument | null;
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Confirmação de exclusão (presentational). `<dialog>` nativo em vez de `window.confirm`: tem
 * rótulo, foco preso, Esc fecha e o foco inicial fica no botão seguro ("Manter").
 */
export function DeleteDocumentDialog({ document, pending, error, onConfirm, onClose }: DeleteDocumentDialogProps) {
  return (
    <Dialog
      open={document !== null}
      onClose={onClose}
      title={document ? `Excluir “${document.title}”?` : "Excluir documento"}
      description="Os trechos saem da busca na hora. Runs antigos continuam citando o que viram."
      className="w-[min(30rem,calc(100vw-1.5rem))]"
    >
      <div className="flex flex-col gap-3 px-5 py-5 sm:px-6">
        {document ? (
          <p className="text-sm text-ink-muted">
            Saem da base <span className="font-mono text-ink tabular-nums">{document.chunks_count}</span>{" "}
            {document.chunks_count === 1 ? "trecho" : "trechos"} de <code className="font-mono text-ink">{document.source}</code>.
          </p>
        ) : null}
        {error ? <p role="alert" className="rounded-md border border-ember/35 bg-ember/8 px-3 py-2 text-sm text-ember">{error}</p> : null}
      </div>
      <footer className="flex justify-end gap-2 border-t border-line-soft px-5 py-4 sm:px-6">
        <Button variant="ghost" onClick={onClose} data-autofocus>Manter documento</Button>
        <Button variant="danger" onClick={onConfirm} disabled={pending}>
          {pending ? "Excluindo…" : "Excluir documento"}
        </Button>
      </footer>
    </Dialog>
  );
}
