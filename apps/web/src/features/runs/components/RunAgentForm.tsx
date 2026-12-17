import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import type { Agent, RunMode, StartRunInput } from "@colmeia/contracts";
import { Play, Sparkle } from "lucide-react";
import { MODE_LABEL } from "@/features/agents/labels";
import { Button } from "@/ui/Button";
import { FieldError } from "@/ui/Field";
import { SegmentedControl } from "@/ui/SegmentedControl";
import { DEMO_PROMPTS, type DemoPrompt } from "../demoPrompts";

export interface RunAgentFormProps {
  agents: Agent[];
  initialSlug?: string;
  pending: boolean;
  /** Erros por campo vindos de um 422 (`errors.input`, `errors.agent_slug`) e a mensagem geral. */
  errors?: Record<string, string[]>;
  error?: string | null;
  onSubmit: (input: StartRunInput) => void;
  onCancel: () => void;
}

const MODES: RunMode[] = ["single_shot", "loop"];

/** Rascunho do run: agente escolhido, modo (segue o padrão do agente ao trocar) e pedido. */
function useRunDraft(agents: Agent[], initialSlug?: string) {
  const [slug, setSlug] = useState(initialSlug ?? agents[0]?.slug ?? "");
  const agent = agents.find((item) => item.slug === slug);
  const [mode, setMode] = useState<RunMode>(agent?.mode ?? "single_shot");
  const [input, setInput] = useState("");

  function chooseAgent(next: string) {
    setSlug(next);
    setMode(agents.find((item) => item.slug === next)?.mode ?? "single_shot");
  }

  function pickDemo(demo: DemoPrompt) {
    setInput(demo.text);
    if (demo.agent && agents.some((item) => item.slug === demo.agent)) chooseAgent(demo.agent);
  }

  return { slug, agent, mode, setMode, input, setInput, chooseAgent, pickDemo };
}

/** Formulário do diálogo "Executar" (presentational): agente, pedido, modo e atalhos de demo. */
export function RunAgentForm({ agents, initialSlug, pending, errors = {}, error, onSubmit, onCancel }: RunAgentFormProps) {
  const draft = useRunDraft(agents, initialSlug);
  const [emptyTried, setEmptyTried] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isEmpty = draft.input.trim() === "";

  function submit(event: FormEvent) {
    event.preventDefault();
    setEmptyTried(true);
    if (isEmpty) return inputRef.current?.focus();
    onSubmit({ agent_slug: draft.slug, input: draft.input.trim(), mode: draft.mode });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col">
      <div className="flex flex-col gap-5 px-5 py-5 sm:px-6">
        <AgentAndMode agents={agents} draft={draft} errors={errors.agent_slug} />
        <PromptField
          inputRef={inputRef}
          value={draft.input}
          onChange={draft.setInput}
          error={emptyTried && isEmpty ? "Escreva o pedido para o agente." : errors.input?.[0]}
        />
        <DemoChips
          onPick={(demo) => {
            draft.pickDemo(demo);
            inputRef.current?.focus();
          }}
        />
        {error ? <p role="alert" className="rounded-md border border-ember/35 bg-ember/8 px-3 py-2 text-sm text-ember">{error}</p> : null}
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line-soft px-5 py-4 sm:px-6">
        <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={pending || !draft.slug} icon={<Play aria-hidden="true" className="size-4" strokeWidth={2} />}>
          {pending ? "Iniciando…" : "Executar"}
        </Button>
      </footer>
    </form>
  );
}

type Draft = ReturnType<typeof useRunDraft>;

function AgentAndMode({ agents, draft, errors }: { agents: Agent[]; draft: Draft; errors?: string[] }) {
  const id = useId();
  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-xs font-medium text-ink-muted">Agente</label>
        <select id={id} value={draft.slug} onChange={(event) => draft.chooseAgent(event.target.value)} className="field-control" aria-invalid={Boolean(errors)}>
          {agents.map((item) => (
            <option key={item.slug} value={item.slug}>{item.name}</option>
          ))}
        </select>
        <FieldError messages={errors} />
      </div>
      <SegmentedControl
        legend="Modo"
        name="run-mode"
        value={draft.mode}
        onChange={draft.setMode}
        options={MODES.map((value) => ({ value, label: MODE_LABEL[value], note: value === draft.agent?.mode ? "padrão" : undefined }))}
      />
    </div>
  );
}

interface PromptFieldProps {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

function PromptField({ inputRef, value, onChange, error }: PromptFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-ink-muted">Pedido</label>
      <textarea
        ref={inputRef}
        id={id}
        data-autofocus
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => (event.metaKey || event.ctrlKey) && event.key === "Enter" && event.currentTarget.form?.requestSubmit()}
        rows={4}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-dica`}
        placeholder="O que o agente deve fazer?"
        className="field-control min-h-28 resize-y py-2.5 leading-relaxed"
      />
      <div id={`${id}-dica`}>
        {error ? <FieldError messages={[error]} /> : <p className="text-xs text-ink-faint">Ctrl + Enter executa.</p>}
      </div>
    </div>
  );
}

function DemoChips({ onPick }: { onPick: (demo: DemoPrompt) => void }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
        <Sparkle aria-hidden="true" className="size-3.5 text-honey" strokeWidth={2} />
        Exemplos de demonstração
      </p>
      <ul aria-label="Exemplos de demonstração" className="mt-2 flex flex-wrap gap-1.5">
        {DEMO_PROMPTS.map((demo) => (
          <li key={demo.trigger}>
            <button
              type="button"
              onClick={() => onPick(demo)}
              aria-label={`Usar exemplo ${demo.trigger}: ${demo.hint}`}
              className="group inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-canvas px-3 text-xs transition-colors duration-(--duration-fast) hover:border-honey/50 hover:bg-honey/8"
            >
              <span className="font-mono font-medium text-honey">{demo.trigger}</span>
              <span className="text-ink-faint group-hover:text-ink-muted">{demo.hint}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
