import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

/**
 * Responde GET /api/agents só com as sementes, a partir da resposta REAL da API.
 * Por quê: os testes rodam em paralelo e outros testes criam agentes dinâmicos por alguns
 * milissegundos. Telas que listam agentes (e os snapshots visuais) precisam de dados determinísticos.
 * A API continua sendo chamada de verdade; só os agentes de outros testes são filtrados.
 */
export async function onlySeedAgents(page: Page): Promise<void> {
  await page.route(/\/api\/agents(\?.*)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const agents = (await response.json()) as Array<{ is_seed: boolean }>;
    await route.fulfill({ response, json: agents.filter((a) => a.is_seed) });
  });
}

/** Navega e espera o shell estar pronto: título da página e selo de status da API resolvido. */
export async function openPage(page: Page, path: string, heading: string | RegExp): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "API on-line" })).toBeVisible();
}

/**
 * `GET /api/runs` (lista) responde só com os runs dos ids informados (vazio = ledger vazio), a partir
 * da resposta REAL. Por quê: o banco de dev acumula runs de outros testes e de testes manuais; a tela
 * de lista (e o snapshot do estado vazio) precisa de dados determinísticos.
 */
export async function onlyRunsOf(page: Page, runIds: () => number[]): Promise<void> {
  await page.route(/\/api\/runs(\?.*)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const body = (await response.json()) as { data: Array<{ id: number }>; meta: Record<string, number> };
    const ids = new Set(runIds());
    const data = body.data.filter((r) => ids.has(r.id));
    await route.fulfill({ response, json: { data, meta: { ...body.meta, total: data.length } } });
  });
}
