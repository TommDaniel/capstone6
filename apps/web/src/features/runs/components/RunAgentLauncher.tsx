import { useState } from "react";
import { Play } from "lucide-react";
import { useAgents } from "@/features/agents/hooks/useAgents";
import { ApiError } from "@/lib/api";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { ErrorState } from "@/ui/ErrorState";
import { LoadingRegion, Skeleton } from "@/ui/Skeleton";
import { useStartRun } from "../hooks/useStartRun";
import { RunAgentForm } from "./RunAgentForm";

interface RunAgentLauncherProps {
  /** Agente já escolhido (página de detalhe). Sem ele, o diálogo abre no primeiro agente. */
  agentSlug?: string;
  agentName?: string;
  variant?: "primary" | "secondary";
}

/** Container: botão "Executar" + diálogo. Ao iniciar, navega para `/runs/:id` (run ao vivo). */
export function RunAgentLauncher({ agentSlug, agentName, variant = "primary" }: RunAgentLauncherProps) {
  const [open, setOpen] = useState(false);
  const agents = useAgents();
  const start = useStartRun({ onStarted: () => setOpen(false) });
  const apiError = start.error instanceof ApiError ? start.error : null;

  function close() {
    setOpen(false);
    start.reset();
  }

  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)} icon={<Play aria-hidden="true" className="size-4" strokeWidth={2} />}>
        {agentName ? `Executar ${agentName}` : "Executar agente"}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={agentName ? `Executar ${agentName}` : "Executar agente"}
        description="O run entra na fila e você acompanha cada passo do harness ao vivo."
      >
        {agents.data ? (
          <RunAgentForm
            agents={agents.data}
            initialSlug={agentSlug}
            pending={start.isPending}
            errors={apiError?.errors}
            error={start.error?.message}
            onSubmit={(input) => start.mutate(input)}
            onCancel={close}
          />
        ) : (
          <AgentsNotReady query={agents} />
        )}
      </Dialog>
    </>
  );
}

function AgentsNotReady({ query }: { query: ReturnType<typeof useAgents> }) {
  if (query.isError) {
    return (
      <div className="p-5 sm:p-6">
        <ErrorState title="Não deu para carregar os agentes" message={query.error.message} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </div>
    );
  }
  return (
    <LoadingRegion label="Carregando agentes" className="flex flex-col gap-4 p-5 sm:p-6">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-28 w-full" />
    </LoadingRegion>
  );
}
