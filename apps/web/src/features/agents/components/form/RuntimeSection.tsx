import type { Effort, ModelInfo, ProviderPrefs } from "@colmeia/contracts";
import { useId } from "react";
import { Checkbox } from "@/ui/Checkbox";
import { Field } from "@/ui/Field";
import { SegmentedControl } from "@/ui/SegmentedControl";
import { TagInput } from "@/ui/TagInput";
import { effortsFor, JEV_ROUTER_ID } from "../../form";
import type { AgentFormState } from "../../hooks/useAgentForm";
import { formatContext, formatPricePair } from "../../modelFormat";
import { EFFORT_LABEL } from "../../labels";
import { FormSection } from "./FormSection";
import { ModelCombobox } from "./ModelCombobox";

interface RuntimeSectionProps {
  form: AgentFormState;
  models: ModelInfo[];
  modelsError?: string | null;
}

type SortChoice = NonNullable<ProviderPrefs["sort"]> | "default";

const SORT_OPTIONS: { value: SortChoice; label: string }[] = [
  { value: "default", label: "Padrão" },
  { value: "price", label: "Menor preço" },
  { value: "throughput", label: "Maior vazão" },
  { value: "latency", label: "Menor latência" },
];

/** Os "botões de ajuste" do runtime (ADR 0008): modelo, effort e provedor do OpenRouter. */
export function RuntimeSection({ form, models, modelsError }: RuntimeSectionProps) {
  const { values, errors, set, setModel } = form;
  const model = models.find((item) => item.id === values.model);
  const efforts = effortsFor(model);
  return (
    <FormSection title="Modelo e provedor" description="Cada agente usa o modelo barato que combina com o trabalho dele. Tudo aqui pode mudar sem deploy.">
      <Field label="Modelo" errors={errors.model} hint={<ModelHint model={model} id={values.model} error={modelsError} />}>
        {(control) => (
          <ModelCombobox
            id={control.id}
            invalid={control["aria-invalid"]}
            describedBy={control["aria-describedby"]}
            value={values.model}
            models={models}
            onChange={setModel}
          />
        )}
      </Field>
      <div>
        <SegmentedControl<Effort>
          legend="Effort (raciocínio)"
          name="agent-effort"
          value={values.effort}
          onChange={(effort) => set("effort", effort)}
          options={efforts.map((value) => ({ value, label: EFFORT_LABEL[value] }))}
        />
        <p className="mt-1.5 text-xs text-ink-faint">
          {model?.supported_efforts ? `Só os níveis que ${model.name} aceita.` : "Todos os níveis; o harness só envia o effort se o modelo aceitar."}
        </p>
      </div>
      <ProviderFields prefs={values.provider_prefs} errors={errors.provider_prefs} onChange={(prefs) => set("provider_prefs", prefs)} />
    </FormSection>
  );
}

function ModelHint({ model, id, error }: { model: ModelInfo | undefined; id: string; error?: string | null }) {
  if (error) return <span className="text-marigold">Catálogo do OpenRouter indisponível ({error}). Digite o id do modelo.</span>;
  if (id === JEV_ROUTER_ID) return <>O JEV escolhe modelo e effort a cada pedido.</>;
  if (!model) return <>Modelo fora do catálogo atual.</>;
  return (
    <span className="font-mono tabular-nums">
      {formatPricePair(model)} por 1M tokens · {formatContext(model.context_length)} de contexto
      {model.supports_tools ? "" : " · sem suporte a tools"}
    </span>
  );
}

interface ProviderFieldsProps {
  prefs: ProviderPrefs;
  errors?: string[];
  onChange: (prefs: ProviderPrefs) => void;
}

function ProviderFields({ prefs, errors, onChange }: ProviderFieldsProps) {
  const fallbackId = useId();
  const patch = (next: Partial<ProviderPrefs>) => onChange({ ...prefs, ...next });
  return (
    <fieldset className="flex flex-col gap-5 rounded-md border border-line-soft p-4">
      <legend className="px-1 text-xs font-medium text-ink-muted">Provedor (objeto <code className="font-mono">provider</code> do OpenRouter)</legend>
      <SegmentedControl<SortChoice>
        legend="Priorizar"
        name="provider-sort"
        value={prefs.sort ?? "default"}
        onChange={(sort) => patch({ sort: sort === "default" ? undefined : sort })}
        options={SORT_OPTIONS}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Ordem preferida" hint="Tenta nesta ordem. Enter adiciona.">
          {(control) => <TagInput id={control.id} describedBy={control["aria-describedby"]} label="Ordem de provedores" values={prefs.order ?? []} onChange={(order) => patch({ order })} placeholder="ex.: deepinfra" />}
        </Field>
        <Field label="Ignorar provedores" hint="Nunca usar estes.">
          {(control) => <TagInput id={control.id} describedBy={control["aria-describedby"]} label="Provedores ignorados" values={prefs.ignore ?? []} onChange={(ignore) => patch({ ignore })} placeholder="ex.: azure" />}
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 sm:items-start">
        <SegmentedControl<"allow" | "deny">
          legend="Coleta de dados pelo provedor"
          name="provider-data"
          value={prefs.data_collection ?? "allow"}
          onChange={(data_collection) => patch({ data_collection })}
          options={[
            { value: "allow", label: "Permitir" },
            { value: "deny", label: "Negar" },
          ]}
        />
        <Checkbox
          id={fallbackId}
          className="sm:mt-6"
          label="Permitir fallback"
          description="Se o provedor escolhido falhar, o OpenRouter tenta outro."
          checked={prefs.allow_fallbacks ?? true}
          onChange={(event) => patch({ allow_fallbacks: event.target.checked })}
        />
      </div>
      {errors?.length ? <p role="alert" className="text-xs text-ember">{errors.join(" ")}</p> : null}
    </fieldset>
  );
}
