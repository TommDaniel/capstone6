import type { Agent } from "@colmeia/contracts";
import { Link } from "react-router";
import { SpotlightCard } from "@/ui/SpotlightCard";
import { cn } from "@/ui/cn";
import { TONE_CHIP } from "@/ui/tone";
import { EFFORT_LABEL, MODE_LABEL, ROLE_META } from "../labels";
import { AgentBadges } from "./AgentBadges";
import { ModelName } from "./ModelName";
import { ToolComb } from "./ToolComb";

/** Card de agente (presentational). O link no nome cobre o card inteiro (padrão "card clicável" acessível). */
export function AgentCard({ agent, sensitiveTools }: { agent: Agent; sensitiveTools?: ReadonlySet<string> }) {
  const role = ROLE_META[agent.role];
  return (
    <SpotlightCard className="flex h-full flex-col">
      <article aria-labelledby={`agent-${agent.slug}`} className="flex h-full flex-col p-5">
        <div>
          <span className={cn("inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium", TONE_CHIP[role.tone])}>
            <role.icon aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
            {role.label}
          </span>
        </div>

        <h2 id={`agent-${agent.slug}`} className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-ink">
          <Link to={`/agentes/${agent.slug}`} className="outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-honey">
            {agent.name}
          </Link>
        </h2>
        <p className="mt-1.5 line-clamp-2 text-sm text-ink-muted">{agent.description || "Sem descrição."}</p>

        <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-line-soft pt-4 text-xs">
          <dt className="text-ink-faint">Modelo</dt>
          <dd className="flex min-w-0"><ModelName id={agent.model} /></dd>
          <dt className="text-ink-faint">Esforço</dt>
          <dd className="text-ink-muted">{EFFORT_LABEL[agent.effort]}</dd>
          <dt className="text-ink-faint">Modo</dt>
          <dd className="text-ink-muted">
            {MODE_LABEL[agent.mode]}
            {agent.mode === "loop" ? <span className="text-ink-faint"> · até {agent.max_iterations} iterações</span> : null}
          </dd>
        </dl>

        <div className="mt-auto flex flex-col gap-3 pt-5">
          <ToolComb tools={agent.tools} sensitiveTools={sensitiveTools} />
          <AgentBadges agent={agent} />
        </div>
      </article>
    </SpotlightCard>
  );
}
