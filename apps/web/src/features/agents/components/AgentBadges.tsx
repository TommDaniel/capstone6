import type { Agent } from "@colmeia/contracts";
import { ArrowRight, Hexagon, Split } from "lucide-react";
import { Badge } from "@/ui/Badge";

/** Selos do agente: semente, delegável (Maestro pode passar tarefas) e cadeia (→ revisor). */
export function AgentBadges({ agent }: { agent: Pick<Agent, "is_seed" | "is_delegable" | "chain_to"> }) {
  return (
    <ul aria-label="Características" className="flex flex-wrap gap-1.5">
      {agent.is_seed ? (
        <li>
          <Badge tone="honey" icon={<Hexagon aria-hidden="true" className="size-3" strokeWidth={2} />} title="Agente semente: vem no código">
            semente
          </Badge>
        </li>
      ) : null}
      {agent.is_delegable ? (
        <li>
          <Badge tone="sage" icon={<Split aria-hidden="true" className="size-3" strokeWidth={2} />} title="O Maestro pode delegar tarefas a este agente">
            delegável
          </Badge>
        </li>
      ) : null}
      {agent.chain_to ? (
        <li>
          <Badge tone="lavender" icon={<ArrowRight aria-hidden="true" className="size-3" strokeWidth={2} />} title={`Ao terminar, dispara ${agent.chain_to} em cadeia`}>
            {agent.chain_to}
          </Badge>
        </li>
      ) : null}
    </ul>
  );
}
