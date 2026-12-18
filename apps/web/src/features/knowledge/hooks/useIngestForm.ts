import { useMemo, useState } from "react";
import type { KnowledgeDocument } from "@colmeia/contracts";
import { ApiError } from "@/lib/api";
import { draftFromFile, EMPTY_DRAFT, hasErrors, isAcceptedFile, MAX_CONTENT_CHARS, toIngestInput, validateIngest, type IngestDraft, type IngestErrors } from "../form";
import { useIngestDocument } from "./useDocuments";

type Field = keyof IngestDraft;
const FIELDS: Field[] = ["title", "source", "content"];

function serverFieldErrors(error: Error | null): IngestErrors {
  if (!(error instanceof ApiError) || error.status !== 422) return {};
  const { title, source, content } = error.errors;
  return { title, source, content };
}

/** Mensagem geral: só quando o erro não é de campo (rede, 500…). */
function generalMessage(error: Error | null): string | null {
  if (!error) return null;
  if (error instanceof ApiError && error.status === 422 && Object.keys(error.errors).length > 0) return null;
  return error.message;
}

export interface IngestFormState {
  draft: IngestDraft;
  errors: IngestErrors;
  fileError: string | null;
  pending: boolean;
  generalError: string | null;
  /** Último documento que entrou na base (para o aviso de sucesso e o destaque na lista). */
  ingested: KnowledgeDocument | null;
  set: (field: Field, value: string) => void;
  loadFile: (file: File) => Promise<void>;
  /** Valida e envia. Devolve o primeiro campo inválido (quem chama move o foco) ou `null`. */
  submit: () => Field | null;
}

/**
 * Estado do formulário "Adicionar documento". Erros locais só depois da primeira tentativa; o 422
 * da API aparece no campo certo e some quando o campo muda. O arquivo é lido no navegador
 * (`File.text()`): nada sobe como upload, vai o texto no mesmo JSON do formulário.
 */
export function useIngestForm(): IngestFormState {
  const mutation = useIngestDocument();
  const [draft, setDraft] = useState<IngestDraft>(EMPTY_DRAFT);
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState<Partial<Record<Field, boolean>>>({});
  const [fileError, setFileError] = useState<string | null>(null);
  const local = useMemo(() => validateIngest(draft), [draft]);
  const server = serverFieldErrors(mutation.error);

  function errorsFor(field: Field): string[] | undefined {
    const messages = [...(submitted ? (local[field] ?? []) : []), ...(dismissed[field] ? [] : (server[field] ?? []))];
    return messages.length > 0 ? messages : undefined;
  }

  function set(field: Field, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setDismissed((current) => ({ ...current, [field]: true }));
  }

  async function loadFile(file: File) {
    if (!isAcceptedFile(file.name)) return setFileError("Só arquivos de texto: .md, .markdown ou .txt.");
    const text = await file.text();
    if (text.length > MAX_CONTENT_CHARS) return setFileError("O arquivo passa de 200 mil caracteres. Divida em partes.");
    setFileError(null);
    setDraft((current) => draftFromFile(current, file.name, text));
    setDismissed({ title: true, source: true, content: true });
  }

  function submit(): Field | null {
    setSubmitted(true);
    if (hasErrors(local)) return FIELDS.find((field) => local[field]?.length) ?? "title";
    setDismissed({});
    mutation.mutate(toIngestInput(draft), {
      onSuccess: () => {
        setDraft(EMPTY_DRAFT);
        setSubmitted(false);
      },
    });
    return null;
  }

  return {
    draft,
    errors: { title: errorsFor("title"), source: errorsFor("source"), content: errorsFor("content") },
    fileError,
    pending: mutation.isPending,
    generalError: generalMessage(mutation.error),
    ingested: mutation.data ?? null,
    set,
    loadFile,
    submit,
  };
}
