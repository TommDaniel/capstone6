import type { IngestDocumentInput } from "@colmeia/contracts";

/** Limites iguais aos da API (POST /api/knowledge/documents). */
export const MAX_CONTENT_CHARS = 200_000;
export const MAX_TITLE_CHARS = 200;
export const ACCEPTED_FILES = ".md,.markdown,.txt,text/markdown,text/plain";

export interface IngestDraft {
  title: string;
  source: string;
  content: string;
}

export type IngestErrors = Partial<Record<keyof IngestDraft, string[]>>;

export const EMPTY_DRAFT: IngestDraft = { title: "", source: "", content: "" };

/** Validação local (a API valida de novo; o 422 dela aparece no mesmo lugar). */
export function validateIngest(draft: IngestDraft): IngestErrors {
  const errors: IngestErrors = {};
  const title = draft.title.trim();
  if (!title) errors.title = ["Dê um título ao documento."];
  else if (title.length > MAX_TITLE_CHARS) errors.title = [`Use até ${MAX_TITLE_CHARS} caracteres.`];
  const content = draft.content.trim();
  if (!content) errors.content = ["Cole o texto ou carregue um arquivo .md/.txt."];
  else if (content.length > MAX_CONTENT_CHARS) errors.content = ["O texto passa de 200 mil caracteres. Divida em mais de um documento."];
  return errors;
}

export function hasErrors(errors: IngestErrors): boolean {
  return Object.values(errors).some((messages) => messages && messages.length > 0);
}

/** Corpo do POST: `source` vazio é omitido (a API usa o título). */
export function toIngestInput(draft: IngestDraft): IngestDocumentInput {
  const source = draft.source.trim();
  return { title: draft.title.trim(), content: draft.content.trim(), ...(source ? { source } : {}) };
}

/** "manual-de-deploy_v2.md" → "manual de deploy v2": título sugerido a partir do arquivo. */
export function titleFromFilename(name: string): string {
  const base = name.replace(/\.[^./]+$/, "");
  return base.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

export function isAcceptedFile(name: string): boolean {
  return /\.(md|markdown|txt)$/i.test(name);
}

/** Preenche o rascunho com um arquivo lido no navegador, sem apagar o que o usuário já digitou. */
export function draftFromFile(draft: IngestDraft, fileName: string, text: string): IngestDraft {
  return {
    title: draft.title.trim() ? draft.title : titleFromFilename(fileName),
    source: draft.source.trim() ? draft.source : fileName,
    content: text,
  };
}

/** Uma fonte é link quando é uma URL http(s) completa. */
export function isUrl(source: string): boolean {
  return /^https?:\/\/\S+$/i.test(source);
}
