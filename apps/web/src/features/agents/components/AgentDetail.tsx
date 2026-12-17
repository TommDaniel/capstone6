import type { Agent } from "@colmeia/contracts";
import { Link } from "react-router";
import { ArrowUpRight, Lock, Wrench } from "lucide-react";
import { CombMeter } from "@/ui/CombMeter";
import { SectionCard } from "@/ui/Card";
import { HexCell } from "@/ui/HexCell";
import { formatDateTime } from "@/lib/format";
import { DEFAULT_SENSITIVE_TOOLS, EFFORT_LABEL, HARD_ITERATION_CAP, MODE_LABEL, providerSummary } from "../labels";
import { ModelName } from "./ModelName";

export function AgentInstructions({ instructions }: { instructions: string }) {
  return (
    <SectionCard heading="Instruções (system prompt)">
      <p className="max-w-[72ch] text-sm leading-relaxed whitespace-pre-wrap text-ink-muted">
        {instructions || "Este agente não tem instruções."}
      </p>
    </SectionCard>
  );
}

export function AgentTools({ tools, sensitiveTools = DEFAULT_SENSITIVE_TOOLS }: { tools: string[]; sensitiveTools?: ReadonlySet<string> }) {
  return (
    <SectionCard heading="Tools" aside={<span className="font-mono text-xs text-ink-faint tabular-nums">{tools.length}</span>}>
      {tools.length === 0 ? (
        <p className="text-sm text-ink-muted">
          Nenhuma tool. Este agente só conversa com o LLM (os guardrails continuam valendo).
        </p>
      ) : (
        <ul aria-label="Tools do agente" className="flex flex-col divide-y divide-line-soft">
          {tools.map((tool) => (
            <ToolRow key={tool} name={tool} sensitive={sensitiveTools.has(tool)} />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function ToolRow({ name, sensitive }: { name: string; sensitive: boolean }) {
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <HexCell tone={sensitive ? "lavender" : "borage"} className="h-[17px] w-[15px]" />
      <code className="font-mono text-sm text-ink">{name}</code>
      {sensitive ? (
        <span className="ml-auto inline-flex items-center gap-1 text-xs text-lavender">
          <Lock aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          requer aprovação humana
        </span>
      ) : (
        <Wrench aria-hidden="true" className="ml-auto size-3.5 text-ink-faint" strokeWidth={1.75} />
      )}
    </li>
  );
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] items-baseline gap-3 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-xs text-ink-faint">{term}</dt>
      <dd className="min-w-0 text-sm text-ink-muted">{children}</dd>
    </div>
  );
}

export function AgentLimits({ agent }: { agent: Agent }) {
  return (
    <SectionCard heading="Modelo e limites">
      <dl className="flex flex-col divide-y divide-line-soft">
        <Row term="Modelo"><ModelName id={agent.model} className="text-sm" /></Row>
        <Row term="Esforço">{EFFORT_LABEL[agent.effort]}</Row>
        <Row term="Provedor">{providerSummary(agent.provider_prefs)}</Row>
        <Row term="Modo">{MODE_LABEL[agent.mode]}</Row>
        <Row term="Iterações">
          <div className="flex flex-wrap items-center gap-3">
            <CombMeter value={agent.max_iterations} max={HARD_ITERATION_CAP} label={`Máximo de iterações: ${agent.max_iterations} de ${HARD_ITERATION_CAP}`} />
            <span className="text-xs">
              <span className="font-mono text-ink tabular-nums">{agent.max_iterations}</span> de {HARD_ITERATION_CAP} (teto do harness)
            </span>
          </div>
        </Row>
        <Row term="Delegável">{agent.is_delegable ? "Sim, o Maestro pode passar tarefas" : "Não"}</Row>
        <Row term="Em cadeia">
          {agent.chain_to ? (
            <Link to={`/agentes/${agent.chain_to}`} className="inline-flex items-center gap-1 text-honey underline-offset-4 hover:underline">
              dispara {agent.chain_to} ao terminar
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          ) : (
            "Nenhum"
          )}
        </Row>
        <Row term="Atualizado">{formatDateTime(agent.updated_at)}</Row>
      </dl>
    </SectionCard>
  );
}
