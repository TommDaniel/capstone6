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
