import { useId, useRef, useState, type FormEvent } from "react";
import type { Run } from "@colmeia/contracts";
import { CornerDownRight, MessagesSquare } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Button } from "@/ui/Button";
import { FieldError } from "@/ui/Field";
import { useStartRun } from "../hooks/useStartRun";

function errorsOf(error: Error | null): { field?: string[]; general?: string } {
  if (!error) return {};
  if (error instanceof ApiError && error.errors.input) return { field: error.errors.input };
  if (error instanceof ApiError && error.errors.previous_run_id) return { general: error.errors.previous_run_id.join(" ") };
  return { general: error.message };
}

/**
 * Compositor "Continuar conversa" (memória soft entre runs). Dispara um run novo do MESMO agente
 * com `previous_run_id` = este run; a API monta a janela com as trocas anteriores e o usuário cai
 * direto no run novo, que mostra "Continua o run #N".
 */
export function ContinueConversation({ run, agentName }: { run: Run; agentName: string }) {
  const start = useStartRun();
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const empty = text.trim() === "";
  const { field, general } = errorsOf(start.error);
  const fieldError = tried && empty ? ["Escreva a próxima mensagem."] : field;

  function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (empty) return ref.current?.focus();
    start.mutate({ agent_slug: run.agent_slug, input: text.trim(), previous_run_id: run.id });
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="rounded-lg border border-line bg-surface">
      <header className="flex items-center gap-2.5 border-b border-line-soft px-5 py-3.5">
        <MessagesSquare aria-hidden="true" className="size-4 text-sage" strokeWidth={1.75} />
        <h2 id={`${id}-titulo`} className="text-sm font-semibold tracking-wide text-ink">Continuar conversa</h2>
      </header>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3 px-5 py-4">
        <label htmlFor={id} className="text-xs font-medium text-ink-muted">Próxima mensagem para {agentName}</label>
        <textarea
          ref={ref}
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => (event.metaKey || event.ctrlKey) && event.key === "Enter" && event.currentTarget.form?.requestSubmit()}
          rows={3}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={`${id}-dica`}
          placeholder="Pergunte algo sobre a resposta acima…"
          className="field-control min-h-20 resize-y py-2.5 leading-relaxed"
        />
        <div id={`${id}-dica`}>
          {fieldError ? (
            <FieldError messages={fieldError} />
          ) : (
            <p className="text-xs text-ink-faint">
              Vira o run seguinte desta conversa: o agente recebe as últimas trocas (memória soft). Ctrl + Enter envia.
            </p>
          )}
        </div>
        {general ? <p role="alert" className="rounded-md border border-ember/35 bg-ember/8 px-3 py-2 text-sm text-ember">{general}</p> : null}
        <Button type="submit" variant="primary" disabled={start.isPending} className="self-end" icon={<CornerDownRight aria-hidden="true" className="size-4" strokeWidth={2} />}>
          {start.isPending ? "Iniciando…" : "Continuar conversa"}
        </Button>
      </form>
    </section>
  );
}
