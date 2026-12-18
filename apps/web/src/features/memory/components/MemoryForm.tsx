import { useState, type FormEvent } from "react";
import { BookmarkPlus } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { cn } from "@/ui/cn";
import { MEMORY_MAX, validateMemory } from "../form";

interface MemoryFormProps {
  agentName: string;
  pending: boolean;
  /** Erros do 422 (`errors.content`) ou falha geral. */
  serverErrors?: string[];
  /** Envia; resolve `true` quando o fato foi gravado (o campo limpa). */
  onSubmit: (content: string) => Promise<boolean>;
}

/** Cadastro manual de um fato (presentational, com o rascunho local). */
export function MemoryForm({ agentName, pending, serverErrors, onSubmit }: MemoryFormProps) {
  const [content, setContent] = useState("");
  const [tried, setTried] = useState(false);
  // O erro da API some quando a pessoa volta a editar (ele falava do texto anterior).
  const [edited, setEdited] = useState(false);
  const local = tried ? validateMemory(content) : null;
  const errors = local ? [local] : edited ? undefined : serverErrors;
  const length = content.trim().length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    setEdited(false);
    if (validateMemory(content)) return;
    if (await onSubmit(content.trim())) {
      setContent("");
      setTried(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate aria-label="Adicionar fato" className="mt-4 flex flex-col gap-3 border-t border-line-soft pt-4">
      <Field
        label="Novo fato"
        errors={errors}
        hint={
          <span className="flex justify-between gap-3">
            <span>Algo que {agentName} deve lembrar em todos os runs.</span>
            <span className={cn("shrink-0 font-mono whitespace-nowrap tabular-nums", length > MEMORY_MAX && "text-ember")}>{formatNumber(length)}/{formatNumber(MEMORY_MAX)}</span>
          </span>
        }
      >
        {(control) => (
          <textarea
            {...control}
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
              setEdited(true);
            }}
            onKeyDown={(event) => (event.metaKey || event.ctrlKey) && event.key === "Enter" && event.currentTarget.form?.requestSubmit()}
            rows={2}
            placeholder="Ex.: o ambiente de staging reinicia toda segunda às 6h."
            className="field-control min-h-16 resize-y py-2 leading-relaxed"
          />
        )}
      </Field>
      <Button type="submit" size="sm" disabled={pending} icon={<BookmarkPlus aria-hidden="true" className="size-4" strokeWidth={1.75} />} className="self-end">
        {pending ? "Gravando…" : "Lembrar fato"}
      </Button>
    </form>
  );
}
