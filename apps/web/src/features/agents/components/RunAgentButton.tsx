import { Play } from "lucide-react";
import { buttonClass } from "@/ui/buttonClass";

/**
 * "Executar" ainda não existe na fase 1 (sem `POST /api/runs`). O botão aparece para mostrar onde a
 * ação vai morar, mas fica `aria-disabled` com a explicação visível, em vez de um botão falso.
 */
export function RunAgentButton({ agentName }: { agentName?: string }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-disabled="true"
        aria-describedby="run-hint"
        onClick={(event) => event.preventDefault()}
        className={buttonClass("primary")}
      >
        <Play aria-hidden="true" className="size-4" strokeWidth={2} />
        {agentName ? `Executar ${agentName}` : "Executar agente"}
      </button>
      <span id="run-hint" className="max-w-[16ch] text-xs leading-tight text-ink-faint">
        Disponível na fase 2
      </span>
    </div>
  );
}
