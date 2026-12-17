import { useState } from "react";
import type { Agent } from "@colmeia/contracts";
import { Trash2 } from "lucide-react";
import { useNavigate } from "react-router";
import { ApiError } from "@/lib/api";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { useDeleteAgent } from "../hooks/useAgentMutations";

/** 409 = o agente tem runs no ledger. Explicamos o porquê em vez de só repetir o código. */
function deleteErrorMessage(error: Error | null): string | null {
  if (!error) return null;
  if (error instanceof ApiError && error.status === 409) {
    return "Este agente já tem runs no ledger. Para não apagar histórico, ele não pode ser excluído.";
  }
  return error.message;
}

/** Zona de exclusão (só agentes dinâmicos; sementes respondem 403). Confirmação em diálogo. */
export function DeleteAgentZone({ agent }: { agent: Agent }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const remove = useDeleteAgent(agent.slug);
  const error = deleteErrorMessage(remove.error);

  function close() {
    setOpen(false);
    remove.reset();
  }

  return (
    <section aria-labelledby="zona-exclusao" className="mt-4 flex flex-col gap-4 rounded-lg border border-ember/30 p-5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <h2 id="zona-exclusao" className="text-sm font-semibold text-ink">Excluir agente</h2>
        <p className="mt-0.5 text-sm text-ink-faint">Só é possível enquanto ele não tiver runs gravados no ledger.</p>
      </div>
      <Button variant="danger" onClick={() => setOpen(true)} icon={<Trash2 aria-hidden="true" className="size-4" />}>
        Excluir agente
      </Button>
      <Dialog open={open} onClose={close} title={`Excluir ${agent.name}?`} description="Esta ação não pode ser desfeita.">
        <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
          <p className="text-sm text-ink-muted">
            O agente <code className="font-mono text-ink">{agent.slug}</code> some do painel e do roteamento do Maestro.
          </p>
          {error ? (
            <p role="alert" className="rounded-md border border-ember/35 bg-ember/8 px-3 py-2 text-sm text-ember">
              {error}
            </p>
          ) : null}
        </div>
        <footer className="flex justify-end gap-2 border-t border-line-soft px-5 py-4 sm:px-6">
          <Button variant="ghost" onClick={close} data-autofocus>
            Manter agente
          </Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: () => void navigate("/agentes") })}>
            {remove.isPending ? "Excluindo…" : "Excluir definitivamente"}
          </Button>
        </footer>
      </Dialog>
    </section>
  );
}
