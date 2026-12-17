import type { ApiError as ApiErrorBody } from "@colmeia/contracts";
import { API_URL } from "./config";

/**
 * Erro único da camada HTTP. Por quê uma classe só: as telas tratam qualquer falha (rede, 404,
 * 422, 500) do mesmo jeito (mensagem + retry), e os testes conseguem checar `status`.
 * `status = 0` significa que a API não respondeu (rede/CORS/API fora do ar).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly errors: Record<string, string[]>;

  constructor(status: number, message: string, errors: Record<string, string[]> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isOffline(): boolean {
    return this.status === 0;
  }
}

const FALLBACK_MESSAGES: Record<number, string> = {
  0: "Não foi possível falar com a API. Ela está rodando na porta 8080?",
  403: "Esta ação não é permitida.",
  404: "Não encontramos o que você procurou.",
  409: "Esta ação conflita com o estado atual.",
  422: "Os dados enviados não passaram na validação.",
};

function fallbackMessage(status: number): string {
  return FALLBACK_MESSAGES[status] ?? `A API respondeu com erro (${status}).`;
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return typeof value === "object" && value !== null && typeof (value as ApiErrorBody).message === "string";
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.length === 0) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = await readJson(response);
  if (!isErrorBody(body)) return new ApiError(response.status, fallbackMessage(response.status));
  return new ApiError(response.status, body.message, body.errors ?? {});
}

export type QueryParams = Record<string, string | number | undefined | null>;

export function buildUrl(path: string, params: QueryParams = {}): string {
  const url = new URL(`${API_URL}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, fallbackMessage(0));
  }
}

/** GET tipado: o tipo de retorno vem do contrato em `@colmeia/contracts`. */
export async function apiGet<T>(path: string, params?: QueryParams, signal?: AbortSignal): Promise<T> {
  const response = await send(buildUrl(path, params), { headers: { Accept: "application/json" }, signal });
  if (!response.ok) throw await toApiError(response);
  return (await readJson(response)) as T;
}

export type SendMethod = "POST" | "PUT" | "DELETE";

/**
 * POST/PUT/DELETE tipado com corpo JSON. Respostas 204 (sem corpo) viram `null`.
 * Por quê junto do GET: o mesmo tratamento de erro (`ApiError` com `errors` por campo do 422)
 * vale para leitura e escrita, então os formulários mostram o erro ao lado do campo certo.
 */
export async function apiSend<T>(method: SendMethod, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: { Accept: "application/json" } };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { Accept: "application/json", "Content-Type": "application/json" };
  }
  const response = await send(buildUrl(path), init);
  if (!response.ok) throw await toApiError(response);
  return (await readJson(response)) as T;
}

/**
 * Health check da API (`GET /api/health`). Só importa se respondeu 2xx.
 * Por quê não `/up`: o `/up` do Laravel for Rust é respondido pelo núcleo do framework, fora da
 * camada de CORS, então o navegador não consegue ler a resposta a partir de :3000.
 */
export async function pingApi(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/api/health`, { signal, cache: "no-store" });
    return response.ok;
  } catch {
    return false;
  }
}
