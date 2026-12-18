import { useId, useRef, useState, type DragEvent, type FormEvent } from "react";
import { CircleCheck, FilePlus, FileUp } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { Button } from "@/ui/Button";
import { Field, FieldError } from "@/ui/Field";
import { cn } from "@/ui/cn";
import { ACCEPTED_FILES, MAX_CONTENT_CHARS } from "../form";
import type { IngestFormState } from "../hooks/useIngestForm";

/** `id` do formulário: o estado vazio da lista leva o foco ao primeiro campo dele. */
export const INGEST_FORM_ID = "adicionar-documento";

/**
 * "Adicionar documento" (presentational): título, fonte opcional e o texto (colado, carregado de
 * um .md/.txt ou arrastado para o campo). O estado vive no `useIngestForm`.
 */
export function IngestForm({ form }: { form: IngestFormState }) {
  const formRef = useRef<HTMLFormElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const invalid = form.submit();
    if (invalid) formRef.current?.querySelector<HTMLElement>(`[name="${invalid}"]`)?.focus();
  }

  return (
    <section aria-labelledby="ingest-heading" className="rounded-lg border border-line bg-surface">
      <header className="border-b border-line-soft px-5 py-3.5">
        <h2 id="ingest-heading" className="text-sm font-semibold tracking-wide text-ink">Adicionar documento</h2>
        <p className="mt-0.5 text-xs text-ink-faint">Vira trechos com embeddings locais. Sem custo por chamada.</p>
      </header>
      <form ref={formRef} id={INGEST_FORM_ID} aria-labelledby="ingest-heading" onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 py-4">
        <Field label="Título" errors={form.errors.title}>
          {(control) => (
            <input {...control} name="title" value={form.draft.title} onChange={(event) => form.set("title", event.target.value)} className="field-control" autoComplete="off" placeholder="Manual de deploy" />
          )}
        </Field>
        <Field label="Fonte (opcional)" hint="Nome do arquivo ou URL. Os agentes citam isto. Vazio = o título." errors={form.errors.source}>
          {(control) => (
            <input {...control} name="source" value={form.draft.source} onChange={(event) => form.set("source", event.target.value)} className="field-control font-mono text-xs" autoComplete="off" placeholder="docs/deploy.md" />
          )}
        </Field>
        <ContentField form={form} />
        <FileButton onFile={(file) => void form.loadFile(file)} error={form.fileError} />
        {form.generalError ? (
          <p role="alert" className="rounded-md border border-ember/35 bg-ember/8 px-3 py-2 text-sm text-ember">{form.generalError}</p>
        ) : null}
        <IngestSuccess form={form} />
        <Button type="submit" variant="primary" disabled={form.pending} icon={<FilePlus aria-hidden="true" className="size-4" strokeWidth={2} />} className="w-full">
          {form.pending ? "Gerando trechos…" : "Adicionar à base"}
        </Button>
      </form>
    </section>
  );
}

function ContentField({ form }: { form: IngestFormState }) {
  const [dragging, setDragging] = useState(false);
  const length = form.draft.content.length;
  const over = length > MAX_CONTENT_CHARS;

  function drop(event: DragEvent<HTMLTextAreaElement>) {
    const file = event.dataTransfer.files[0];
    setDragging(false);
    if (!file) return;
    event.preventDefault();
    void form.loadFile(file);
  }

  return (
    <Field
      label="Conteúdo (texto ou markdown)"
      errors={form.errors.content}
      hint={
        <span className="flex justify-between gap-3">
          <span>Cole aqui ou arraste um arquivo para o campo.</span>
          <span className={cn("shrink-0 font-mono whitespace-nowrap tabular-nums", over && "text-ember")}>
            {formatNumber(length)} / {formatNumber(MAX_CONTENT_CHARS)}
          </span>
        </span>
      }
    >
      {(control) => (
        <textarea
          {...control}
          name="content"
          value={form.draft.content}
          onChange={(event) => form.set("content", event.target.value)}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
          rows={9}
          spellCheck={false}
          placeholder={"# Deploy\n\nO deploy de produção roda às terças…"}
          className={cn("field-control min-h-48 resize-y py-2.5 font-mono text-xs leading-relaxed", dragging && "border-honey bg-honey/6")}
        />
      )}
    </Field>
  );
}

/** Input de arquivo nativo (acessível por teclado) com a cara de um botão secundário. */
function FileButton({ onFile, error }: { onFile: (file: File) => void; error: string | null }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className={cn(
          "inline-flex h-9 w-fit cursor-pointer items-center gap-2 rounded-md border border-dashed border-line px-3 text-sm text-ink-muted transition-colors duration-(--duration-fast)",
          "hover:border-honey/50 hover:text-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-honey",
        )}
      >
        <FileUp aria-hidden="true" className="size-4" strokeWidth={1.75} />
        Carregar arquivo .md ou .txt
        <input
          id={id}
          type="file"
          accept={ACCEPTED_FILES}
          className="sr-only"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-erro` : undefined}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onFile(file);
            event.target.value = ""; // o mesmo arquivo pode ser escolhido de novo
          }}
        />
      </label>
      <FieldError id={`${id}-erro`} messages={error ? [error] : undefined} />
    </div>
  );
}

function IngestSuccess({ form }: { form: IngestFormState }) {
  const doc = form.ingested;
  return (
    <p role="status" className={cn("text-sm", doc ? "flex items-start gap-2 rounded-md border border-sage/35 bg-sage/10 px-3 py-2 text-ink" : "sr-only")}>
      {doc ? (
        <>
          <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-sage" strokeWidth={2} />
          <span>
            <strong className="font-semibold">{doc.title}</strong> entrou na base em{" "}
            <span className="font-mono tabular-nums">{doc.chunks_count}</span> {doc.chunks_count === 1 ? "trecho" : "trechos"}.
          </span>
        </>
      ) : null}
    </p>
  );
}
