import type { IngestDocumentInput, KnowledgeDocument, KnowledgeHit } from "@colmeia/contracts";
import { apiGet, apiSend } from "@/lib/api";

export const knowledgeKeys = {
  documents: ["knowledge", "documents"] as const,
  search: (q: string, topK: number) => ["knowledge", "search", q, topK] as const,
};

export function fetchDocuments(signal?: AbortSignal): Promise<KnowledgeDocument[]> {
  return apiGet<KnowledgeDocument[]>("/api/knowledge/documents", undefined, signal);
}

/** `POST /api/knowledge/documents` → 201 com o documento já fatiado em trechos (embeddings locais). */
export function ingestDocument(input: IngestDocumentInput): Promise<KnowledgeDocument> {
  return apiSend<KnowledgeDocument>("POST", "/api/knowledge/documents", input);
}

export function deleteDocument(id: number): Promise<null> {
  return apiSend<null>("DELETE", `/api/knowledge/documents/${id}`);
}

/** A mesma busca que a tool `search_knowledge` faz: o laboratório mostra o que o agente veria. */
export function searchKnowledge(q: string, topK: number, signal?: AbortSignal): Promise<KnowledgeHit[]> {
  return apiGet<KnowledgeHit[]>("/api/knowledge/search", { q, top_k: topK }, signal);
}
