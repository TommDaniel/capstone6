import type { Agent, RunStatus } from "@colmeia/contracts";
import { ChevronDown, X } from "lucide-react";
import { Button } from "@/ui/Button";
import type { RunFilters } from "../api";
import { RUN_STATUSES, STATUS_META, isRunStatus } from "../status";

interface RunFiltersBarProps {
  filters: RunFilters;
  agents: Agent[];
  onStatus: (status: RunStatus | undefined) => void;
  onAgent: (agent: string | undefined) => void;
  onClear: () => void;
}

const SELECT =
  "h-9 w-full appearance-none rounded-md border border-line bg-surface pr-9 pl-3 text-sm text-ink transition-colors hover:border-ink-faint/60 sm:w-56";

function SelectField({ id, label, children, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-ink-faint">
        {label}
      </label>
      <div className="relative">
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={SELECT}>
          {children}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-faint" />
      </div>
    </div>
  );
}

/** Filtros nativos (select): controle padrão que todo mundo sabe usar, acessível por teclado. */
export function RunFiltersBar({ filters, agents, onStatus, onAgent, onClear }: RunFiltersBarProps) {
  const hasFilter = Boolean(filters.status || filters.agent);
  return (
    <div role="search" aria-label="Filtrar runs" className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end">
      <SelectField id="filter-status" label="Status" value={filters.status ?? ""} onChange={(value) => onStatus(isRunStatus(value) ? value : undefined)}>
        <option value="">Todos os status</option>
        {RUN_STATUSES.map((status) => (
          <option key={status} value={status}>
            {STATUS_META[status].label}
          </option>
        ))}
      </SelectField>
      <SelectField id="filter-agent" label="Agente" value={filters.agent ?? ""} onChange={(value) => onAgent(value || undefined)}>
        <option value="">Todos os agentes</option>
        {agents.map((agent) => (
          <option key={agent.slug} value={agent.slug}>
            {agent.name}
          </option>
        ))}
      </SelectField>
      {hasFilter ? (
        <Button variant="ghost" size="sm" onClick={onClear} icon={<X aria-hidden="true" className="size-4" />} className="sm:mb-0.5">
          Limpar filtros
        </Button>
      ) : null}
    </div>
  );
}
