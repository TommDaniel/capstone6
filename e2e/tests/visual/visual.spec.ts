import { expect, test, type Page } from "@playwright/test";
import { onlySeedAgents, openPage } from "../../support/page";

/**
 * Regressão visual (ADR 0007): se uma mudança de CSS/layout altera uma tela sem querer, o pixel
 * diff quebra o teste. Determinismo:
 *  - só os agentes semente (outros testes criam agentes em paralelo);
 *  - animações desligadas e `prefers-reduced-motion: reduce` (pulsos, spotlight, Motion);
 *  - datas/horários do banco mascarados (o seed regrava `updated_at` a cada `compose up`);
 *  - tema escuro (padrão do produto), fuso e locale fixos no config.
 * Baselines por projeto: `desktop` (1440x900) e `mobile` (Pixel 7).
 */
test.use({ colorScheme: "dark" });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await onlySeedAgents(page);
});

/** Datas no formato pt-BR (17/12/2026, 18:06:01) mudam a cada seed: viram uma tarja. */
function volatileDates(page: Page) {
  return [page.getByRole("definition").filter({ hasText: /\d{2}\/\d{2}\/\d{4}/ })];
}

test("agentes", async ({ page }) => {
  await openPage(page, "/agentes", "Agentes");
  await expect(page.getByRole("list", { name: "Agentes" }).getByRole("article")).toHaveCount(4);
  await expect(page).toHaveScreenshot("agentes.png", { fullPage: true, mask: volatileDates(page) });
});

test("detalhe do maestro", async ({ page }) => {
  await openPage(page, "/agentes/maestro", "Maestro");
  await expect(page.getByRole("list", { name: "Tools do agente" }).getByRole("listitem")).toHaveCount(2);
  await expect(page).toHaveScreenshot("agente-maestro.png", { fullPage: true, mask: volatileDates(page) });
});

test("runs vazio", async ({ page }) => {
  await openPage(page, "/runs", "Runs");
  await expect(page.getByRole("heading", { name: "O ledger ainda está vazio" })).toBeVisible();
  await expect(page).toHaveScreenshot("runs-vazio.png", { fullPage: true, mask: volatileDates(page) });
});
