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

type Responder = (url: URL) => { status?: number; body?: unknown } | undefined;

/**
 * Mock de `fetch` por rota. Rotas sem resposta devolvem 404. `/api/health` responde 200 por padrão.
 * Retorna o spy para checar chamadas.
 */
export function mockFetch(respond: Responder) {
  const spy = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.pathname === "/api/health") return new Response("", { status: 200 });
    const result = respond(url) ?? { status: 404, body: { message: "Não encontrado" } };
    return new Response(result.body === undefined ? "" : JSON.stringify(result.body), {
      status: result.status ?? 200,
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
