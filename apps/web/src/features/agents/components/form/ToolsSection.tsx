import type { ToolInfo } from "@colmeia/contracts";
import { Lock } from "lucide-react";
import { FieldError } from "@/ui/Field";
import { cn } from "@/ui/cn";
import { MAX_TOOLS } from "../../form";
import type { AgentFormState } from "../../hooks/useAgentForm";
import { FormSection, LockedBadge } from "./FormSection";

interface ToolsSectionProps {
  form: AgentFormState;
  catalog: ToolInfo[];
  catalogError?: string | null;
  locked: boolean;
}

/** Junta o catálogo com as tools já escolhidas (uma tool antiga que saiu do registro continua visível). */
function toolOptions(catalog: ToolInfo[], selected: string[]): ToolInfo[] {
  const known = new Set(catalog.map((tool) => tool.name));
  const missing = selected.filter((name) => !known.has(name)).map((name) => ({ name, description: "Fora do registro atual.", is_sensitive: false, input_schema: {} }));
  return [...catalog, ...missing];
}

/** Multi-seleção de tools (checkboxes): o agente só pode chamar o que estiver marcado aqui. */
export function ToolsSection({ form, catalog, catalogError, locked }: ToolsSectionProps) {
  const { values, errors, set } = form;
  const options = toolOptions(catalog, values.tools);
  const toggle = (name: string, on: boolean) => set("tools", on ? [...values.tools, name] : values.tools.filter((tool) => tool !== name));
  return (
    <FormSection title="Tools" description="O que o agente pode fazer além de conversar. Tools sensíveis pausam o run até um humano aprovar.">
      <fieldset aria-describedby="tools-count" disabled={locked}>
        <legend className="mb-2 flex w-full flex-wrap items-center gap-2 text-xs font-medium text-ink-muted">
          Tools permitidas
          {locked ? <LockedBadge /> : null}
          <span id="tools-count" className="ml-auto font-mono text-ink-faint tabular-nums">
            {values.tools.length} de {MAX_TOOLS}
          </span>
        </legend>
        {catalogError ? <p className="mb-2 text-xs text-marigold">Catálogo de tools indisponível ({catalogError}). Mostrando só as já escolhidas.</p> : null}
        <ul aria-label="Tools disponíveis" className="grid gap-2 sm:grid-cols-2">
          {options.map((tool) => (
            <ToolOption key={tool.name} tool={tool} checked={values.tools.includes(tool.name)} onToggle={toggle} />
          ))}
        </ul>
      </fieldset>
      <FieldError messages={errors.tools} />
    </FormSection>
  );
}

function ToolOption({ tool, checked, onToggle }: { tool: ToolInfo; checked: boolean; onToggle: (name: string, on: boolean) => void }) {
  return (
    <li>
      <label
        className={cn(
          "flex h-full cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 transition-colors duration-(--duration-fast)",
          "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-honey has-[:disabled]:cursor-not-allowed",
          checked ? "border-honey/45 bg-honey/6" : "border-line hover:border-ink-faint/50",
        )}
      >
        <input type="checkbox" checked={checked} onChange={(event) => onToggle(tool.name, event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--c-honey-fill)]" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <code className="font-mono text-sm text-ink">{tool.name}</code>
            {tool.is_sensitive ? (
              <span className="inline-flex items-center gap-1 text-2xs font-medium text-lavender">
                <Lock aria-hidden="true" className="size-3" strokeWidth={2} />
                aprovação humana
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block text-xs text-ink-faint">{tool.description}</span>
        </span>
      </label>
    </li>
  );
}
