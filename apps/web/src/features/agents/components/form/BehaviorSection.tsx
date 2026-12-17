import type { Agent, RunMode } from "@colmeia/contracts";
import { useId } from "react";
import { Checkbox } from "@/ui/Checkbox";
import { CombMeter } from "@/ui/CombMeter";
import { Field } from "@/ui/Field";
import { SegmentedControl } from "@/ui/SegmentedControl";
import type { AgentFormState } from "../../hooks/useAgentForm";
import { HARD_ITERATION_CAP, MODE_LABEL } from "../../labels";
import { FormSection, LockedBadge } from "./FormSection";

interface BehaviorSectionProps {
  form: AgentFormState;
  agents: Agent[];
  ownSlug?: string;
  isLocked: (field: "is_delegable" | "chain_to") => boolean;
}

const MODES: RunMode[] = ["single_shot", "loop"];

/** Como o loop roda: modo, limite de iterações, se o Maestro pode delegar e a cadeia. */
export function BehaviorSection({ form, agents, ownSlug, isLocked }: BehaviorSectionProps) {
  const { values, errors, set } = form;
  const delegableId = useId();
  const others = agents.filter((agent) => agent.slug !== ownSlug);
  return (
    <FormSection title="Comportamento" description="Single-shot responde numa chamada. Loop repete pensar → tool → observar até terminar ou bater o limite.">
      <SegmentedControl
        legend="Modo"
        name="agent-mode"
        value={values.mode}
        onChange={(mode) => set("mode", mode)}
        options={MODES.map((value) => ({ value, label: MODE_LABEL[value] }))}
      />
      <Field label="Máximo de iterações" errors={errors.max_iterations} hint={`De 1 a ${HARD_ITERATION_CAP}. O harness corta o run ao atingir o limite.`}>
        {(control) => (
          <div className="flex flex-wrap items-center gap-4">
            <input
              {...control}
              type="number"
              inputMode="numeric"
              min={1}
              max={HARD_ITERATION_CAP}
              value={Number.isNaN(values.max_iterations) ? "" : values.max_iterations}
              onChange={(event) => set("max_iterations", event.target.valueAsNumber)}
              className="field-control w-24 font-mono tabular-nums"
            />
            <CombMeter value={values.max_iterations || 0} max={HARD_ITERATION_CAP} label={`Limite de iterações: ${values.max_iterations || 0} de ${HARD_ITERATION_CAP}`} />
          </div>
        )}
      </Field>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">{isLocked("is_delegable") ? <LockedBadge /> : null}</div>
        <Checkbox
          id={delegableId}
          label="Delegável"
          description="O Maestro pode passar tarefas para este agente (handoff)."
          checked={values.is_delegable}
          disabled={isLocked("is_delegable")}
          onChange={(event) => set("is_delegable", event.target.checked)}
        />
      </div>
      <Field label="Em cadeia" errors={errors.chain_to} hint="Ao terminar com sucesso, dispara este agente com a resposta (ex.: Revisor)." badge={isLocked("chain_to") ? <LockedBadge /> : null}>
        {(control) => (
          <select {...control} value={values.chain_to ?? ""} disabled={isLocked("chain_to")} onChange={(event) => set("chain_to", event.target.value || null)} className="field-control sm:max-w-xs">
            <option value="">Nenhum</option>
            {others.map((agent) => (
              <option key={agent.slug} value={agent.slug}>{agent.name}</option>
            ))}
          </select>
        )}
      </Field>
    </FormSection>
  );
}
