import type { AgentRole } from "@colmeia/contracts";
import { Field } from "@/ui/Field";
import { LIMITS } from "../../form";
import type { AgentFormState } from "../../hooks/useAgentForm";
import { ROLE_META } from "../../labels";
import { CharCount, FormSection, LockedBadge } from "./FormSection";

const ROLES = Object.keys(ROLE_META) as AgentRole[];

interface SectionProps {
  form: AgentFormState;
  isLocked: (field: "name" | "role" | "description" | "instructions") => boolean;
}

export function IdentitySection({ form, isLocked }: SectionProps) {
  const { values, errors, set } = form;
  return (
    <FormSection title="Identidade" description="Quem é o agente e como ele deve se comportar. As instruções viram o system prompt.">
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Field label="Nome" errors={errors.name} badge={isLocked("name") ? <LockedBadge /> : null}>
          {(control) => (
            <input {...control} value={values.name} readOnly={isLocked("name")} onChange={(event) => set("name", event.target.value)} maxLength={LIMITS.name} placeholder="Ex.: Analista de custos" className="field-control" />
          )}
        </Field>
        <Field label="Papel" errors={errors.role} badge={isLocked("role") ? <LockedBadge /> : null}>
          {(control) => (
            <select {...control} value={values.role} disabled={isLocked("role")} onChange={(event) => set("role", event.target.value as AgentRole)} className="field-control">
              {ROLES.map((role) => (
                <option key={role} value={role}>{ROLE_META[role].label}</option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <Field label="Descrição" errors={errors.description} hint={<CharCount value={values.description} max={LIMITS.description} />} badge={isLocked("description") ? <LockedBadge /> : null}>
        {(control) => (
          <textarea {...control} value={values.description} readOnly={isLocked("description")} rows={2} onChange={(event) => set("description", event.target.value)} placeholder="Uma frase: o que ele resolve. O Maestro usa isto para decidir quando delegar." className="field-control resize-y py-2" />
        )}
      </Field>
      <Field label="Instruções (system prompt)" errors={errors.instructions} badge={isLocked("instructions") ? <LockedBadge /> : null}>
        {(control) => (
          <textarea {...control} value={values.instructions} readOnly={isLocked("instructions")} rows={8} onChange={(event) => set("instructions", event.target.value)} placeholder="Você é… Use as tools quando… Responda em português…" className="field-control min-h-40 resize-y py-2.5 leading-relaxed" />
        )}
      </Field>
    </FormSection>
  );
}
