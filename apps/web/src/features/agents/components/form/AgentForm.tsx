import type { FormEvent, ReactNode } from "react";
import type { Agent, AgentInput, ModelInfo, ToolInfo } from "@colmeia/contracts";
import { Hexagon, Save } from "lucide-react";
import { Button } from "@/ui/Button";
import { SEED_LOCKED, type AgentField } from "../../form";
import type { AgentFormState } from "../../hooks/useAgentForm";
import { BehaviorSection } from "./BehaviorSection";
import { IdentitySection } from "./IdentitySection";
import { RuntimeSection } from "./RuntimeSection";
import { ToolsSection } from "./ToolsSection";

export interface AgentFormProps {
  form: AgentFormState;
  agents: Agent[];
  tools: ToolInfo[];
  toolsError?: string | null;
  models: ModelInfo[];
  modelsError?: string | null;
  ownSlug?: string;
  isSeed?: boolean;
  submitting: boolean;
  submitLabel: string;
  error?: string | null;
  onSubmit: (values: AgentInput) => void;
  onCancel: () => void;
  /** Conteúdo extra no fim (ex.: zona de exclusão no editar). */
  children?: ReactNode;
}

/**
 * Formulário de agente (presentational): compõe as seções e o rodapé fixo com salvar/cancelar.
 * Em semente, os campos controlados pelo código ficam somente leitura (a API também recusa: 422).
 */
export function AgentForm(props: AgentFormProps) {
  const { form, isSeed = false, onSubmit } = props;
  const isLocked = (field: AgentField) => isSeed && SEED_LOCKED.has(field);

  function submit(event: FormEvent) {
    event.preventDefault();
    const values = form.submit();
    if (values) onSubmit(values);
  }

  return (
    <form onSubmit={submit} noValidate aria-label={props.submitLabel}>
      {isSeed ? <SeedNotice /> : null}
      <IdentitySection form={form} isLocked={isLocked} />
      <ToolsSection form={form} catalog={props.tools} catalogError={props.toolsError} locked={isLocked("tools")} />
      <BehaviorSection form={form} agents={props.agents} ownSlug={props.ownSlug} isLocked={isLocked} />
      <RuntimeSection form={form} models={props.models} modelsError={props.modelsError} />
      {props.children}
      <FormFooter dirty={form.dirty} submitting={props.submitting} submitLabel={props.submitLabel} error={props.error} onCancel={props.onCancel} />
    </form>
  );
}

function SeedNotice() {
  return (
    <div role="note" className="mb-8 flex items-start gap-3 rounded-lg border border-honey/35 bg-honey/8 px-4 py-3 text-sm text-ink">
      <Hexagon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-honey" strokeWidth={2} />
      <p>
        <strong className="font-semibold">Agente semente.</strong> Identidade, instruções, tools, delegação e cadeia são versionados no código.
        Aqui você ajusta o runtime: modelo, effort, provedor, modo e limite de iterações.
      </p>
    </div>
  );
}

interface FormFooterProps {
  dirty: boolean;
  submitting: boolean;
  submitLabel: string;
  error?: string | null;
  onCancel: () => void;
}

function FormFooter({ dirty, submitting, submitLabel, error, onCancel }: FormFooterProps) {
  return (
    <div className="sticky bottom-16 z-10 -mx-4 mt-4 border-t border-line-soft bg-canvas/92 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8 lg:bottom-0">
      {error ? (
        <p role="alert" className="mb-3 rounded-md border border-ember/35 bg-ember/8 px-3 py-2 text-sm text-ember">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p aria-live="polite" className="mr-auto text-xs text-ink-faint">
          {dirty ? "Alterações não salvas" : ""}
        </p>
        <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={submitting} icon={<Save aria-hidden="true" className="size-4" strokeWidth={2} />}>
          {submitting ? "Salvando…" : submitLabel}
        </Button>
      </div>
    </div>
  );
}
