import { useMemo, useState } from "react";
import type { AgentInput, ModelInfo } from "@colmeia/contracts";
import { diffAgent, effortsFor, hasErrors, reconcileEffort, validateAgent, type AgentField, type FieldErrors } from "../form";

export interface AgentFormState {
  values: AgentInput;
  errors: FieldErrors;
  dirty: boolean;
  set: <K extends AgentField>(field: K, value: AgentInput[K]) => void;
  setModel: (id: string, model: ModelInfo | undefined) => void;
  /** Marca como enviado e devolve os valores se a validação local passar. */
  submit: () => AgentInput | null;
  setServerErrors: (errors: FieldErrors) => void;
}

function merge(local: FieldErrors, server: FieldErrors): FieldErrors {
  const result: FieldErrors = { ...server };
  for (const [field, messages] of Object.entries(local) as [AgentField, string[]][]) {
    result[field] = [...messages, ...(server[field] ?? [])];
  }
  return result;
}

/**
 * Estado do formulário de agente. Erros locais só aparecem depois da primeira tentativa de salvar
 * (não gritar enquanto a pessoa ainda digita); erros do 422 aparecem na hora e somem quando o campo muda.
 */
export function useAgentForm(initial: AgentInput, ownSlug?: string): AgentFormState {
  const [values, setValues] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const local = useMemo(() => validateAgent(values, ownSlug), [values, ownSlug]);
  const dirty = useMemo(() => Object.keys(diffAgent(initial, values)).length > 0, [initial, values]);

  function set<K extends AgentField>(field: K, value: AgentInput[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => ({ ...current, [field]: undefined }));
  }

  function setModel(id: string, model: ModelInfo | undefined) {
    setValues((current) => ({ ...current, model: id, effort: reconcileEffort(current.effort, effortsFor(model)) }));
    setServerErrors((current) => ({ ...current, model: undefined, effort: undefined }));
  }

  function submit(): AgentInput | null {
    setSubmitted(true);
    return hasErrors(local) ? null : values;
  }

  return { values, errors: merge(submitted ? local : {}, serverErrors), dirty, set, setModel, submit, setServerErrors };
}
