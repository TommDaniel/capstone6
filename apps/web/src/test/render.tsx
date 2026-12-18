import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router";
import { vi } from "vitest";
import { routes } from "@/routes";

export function createTestQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } } });
}

export function withQuery(ui: ReactElement, client = createTestQueryClient()) {
  return <QueryClientProvider client={client}>{ui}</QueryClientProvider>;
}

/** Monta o app inteiro numa rota, com o mesmo roteamento de produção. */
export function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = createTestQueryClient();
  return { router, ...render(withQuery(<RouterProvider router={router} />, client)) };
}

type Responder = (url: URL, request: { method: string; body: unknown }) => { status?: number; body?: unknown } | undefined;

function toUrl(input: RequestInfo | URL): URL {
  if (typeof input === "string") return new URL(input);
  return new URL(input instanceof URL ? input.href : input.url);
}

function parseBody(init: RequestInit | undefined): unknown {
  return typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
}

/**
 * Mock de `fetch` por rota. Rotas sem resposta devolvem 404. `/api/health` responde 200 por padrão.
 * Retorna o spy para checar chamadas.
 */
export function mockFetch(respond: Responder) {
  const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = toUrl(input);
    if (url.pathname === "/api/health") return new Response("", { status: 200 });
    const request = { method: init?.method ?? "GET", body: parseBody(init) };
    const result = respond(url, request) ?? { status: 404, body: { message: "Não encontrado" } };
    const status = result.status ?? 200;
    // 204/205/304 não podem ter corpo (o construtor de Response lança erro).
    const bodyless = status === 204 || status === 205 || status === 304;
    return new Response(bodyless || result.body === undefined ? null : JSON.stringify(result.body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

/** Item `index` de uma lista de elementos, falhando o teste com mensagem clara se não existir. */
export function nth<T>(items: T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`Esperava um item na posição ${index}, mas a lista tem ${items.length}`);
  return item;
}

/** Chamadas feitas ao `fetch` mockado com um método (ex.: POST), com a URL e o corpo já lidos. */
export function sentRequests(spy: ReturnType<typeof mockFetch>, method: string): { path: string; body: unknown }[] {
  return spy.mock.calls
    .filter(([, init]) => init?.method === method)
    .map(([input, init]) => ({
      path: new URL(String(input)).pathname,
      body: parseBody(init),
    }));
}
