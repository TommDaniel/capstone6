import type { APIRequestContext, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { API_URL, JSON_HEADERS } from "./api";

/**
 * Helpers da fase 3 (RAG e memória). Documentos e fatos são compartilhados no banco de dev (a base é
 * global e a memória é por agente), então todo teste:
 *  - usa textos ÚNICOS (um código aleatório + um assunto que nenhum outro teste usa), para a busca
 *    por significado e a deduplicação de fatos (similaridade >= 0.92) não cruzarem testes paralelos;
 *  - apaga o que criou no teardown (fixtures `trackDocument`/`trackMemory`), mesmo se falhar.
 */

export interface DocumentJson {
  id: number;
  title: string;
  source: string;
  chars: number;
  chunks_count: number;
  created_at: string;
}

export interface HitJson {
  document_id: number;
  document: string;
  source: string;
  chunk_id: number;
  score: number;
  excerpt: string;
}

export interface MemoryJson {
  id: number;
  agent_slug: string;
  content: string;
  source_run_id: number | null;
  created_at: string;
}

/** Código curto e aleatório para deixar títulos/fatos únicos por execução. */
export function qaCode(): string {
  return `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 1e6).toString(36)}`.toUpperCase();
}

export async function postDocument(request: APIRequestContext, data: { title: string; content: string; source?: string }) {
  return request.post(`${API_URL}/api/knowledge/documents`, { headers: JSON_HEADERS, data });
}

export async function ingestDocument(request: APIRequestContext, data: { title: string; content: string; source?: string }): Promise<DocumentJson> {
  const res = await postDocument(request, data);
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as DocumentJson;
}

export async function searchKnowledge(request: APIRequestContext, q: string, topK?: number): Promise<HitJson[]> {
  const params: Record<string, string | number> = { q };
  if (topK !== undefined) params.top_k = topK;
  const res = await request.get(`${API_URL}/api/knowledge/search`, { headers: JSON_HEADERS, params });
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()) as HitJson[];
}

export async function listDocuments(request: APIRequestContext): Promise<DocumentJson[]> {
  const res = await request.get(`${API_URL}/api/knowledge/documents`, { headers: JSON_HEADERS });
  expect(res.status()).toBe(200);
  return (await res.json()) as DocumentJson[];
}

export async function deleteDocumentQuietly(request: APIRequestContext, id: number): Promise<void> {
  const res = await request.delete(`${API_URL}/api/knowledge/documents/${id}`, { headers: JSON_HEADERS });
  if (![204, 404].includes(res.status())) throw new Error(`limpeza do documento ${id} falhou: HTTP ${res.status()}`);
}

export async function postMemory(request: APIRequestContext, data: { agent_slug: string; content: string }) {
  return request.post(`${API_URL}/api/memories`, { headers: JSON_HEADERS, data });
}

export async function listMemories(request: APIRequestContext, agent: string): Promise<MemoryJson[]> {
  const res = await request.get(`${API_URL}/api/memories`, { headers: JSON_HEADERS, params: { agent } });
  expect(res.status()).toBe(200);
  return (await res.json()) as MemoryJson[];
}

export async function deleteMemoryQuietly(request: APIRequestContext, id: number): Promise<void> {
  const res = await request.delete(`${API_URL}/api/memories/${id}`, { headers: JSON_HEADERS });
  if (![204, 404].includes(res.status())) throw new Error(`limpeza do fato ${id} falhou: HTTP ${res.status()}`);
}

/**
 * `GET /api/knowledge/documents` responde só com os documentos dos ids informados, a partir da
 * resposta REAL (mesma ideia do `onlyRunsOf`): a base é global e outros testes ingerem em paralelo.
 */
export async function onlyDocumentsOf(page: Page, ids: () => number[]): Promise<void> {
  await page.route(/\/api\/knowledge\/documents(\?.*)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const mine = new Set(ids());
    const docs = (await response.json()) as DocumentJson[];
    await route.fulfill({ response, json: docs.filter((d) => mine.has(d.id)) });
  });
}

/** `GET /api/knowledge/search` só com trechos dos documentos informados (resposta real filtrada). */
export async function onlyHitsOf(page: Page, ids: () => number[]): Promise<void> {
  await page.route(/\/api\/knowledge\/search(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const mine = new Set(ids());
    const hits = (await response.json()) as HitJson[];
    await route.fulfill({ response, json: hits.filter((h) => mine.has(h.document_id)) });
  });
}

/** `GET /api/memories?agent=` só com os fatos informados (vazio = agente sem memória). */
export async function onlyMemoriesOf(page: Page, ids: () => number[]): Promise<void> {
  await page.route(/\/api\/memories(\?.*)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const mine = new Set(ids());
    const memories = (await response.json()) as MemoryJson[];
    await route.fulfill({ response, json: memories.filter((m) => mine.has(m.id)) });
  });
}
