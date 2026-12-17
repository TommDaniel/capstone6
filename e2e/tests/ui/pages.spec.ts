import { expect, test } from "@playwright/test";
import { openPage } from "../../support/page";

/** Telas da fase 1 que ainda não têm dados: precisam ser honestas e ensinar o que vai existir. */
test("runs: ledger vazio com filtros e convite para conhecer os agentes", async ({ page }) => {
  await openPage(page, "/runs", "Runs");
  await expect(page.getByRole("search", { name: "Filtrar runs" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveValue("");
  await expect(page.getByRole("heading", { name: "O ledger ainda está vazio" })).toBeVisible();

  await page.getByRole("link", { name: "Conhecer os agentes" }).click();
  await expect(page).toHaveURL(/\/agentes$/);
});

test("runs: filtro de status vai para a URL (link compartilhável)", async ({ page }) => {
  await openPage(page, "/runs", "Runs");
  await page.getByRole("combobox", { name: "Status" }).selectOption({ label: "Falhou" });
  await expect(page).toHaveURL(/status=failed/);

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveValue("failed");
});

test("run inexistente mostra estado de não encontrado", async ({ page }) => {
  await page.goto("/runs/999999");
  await expect(page.getByRole("heading", { level: 1, name: "Run não encontrado" })).toBeVisible();
});

test("aprovações explica que chega na fase 2", async ({ page }) => {
  await openPage(page, "/aprovacoes", "Aprovações");
  await expect(page.getByRole("heading", { name: "Chega na fase 2" })).toBeVisible();
});

test("conhecimento explica que chega na fase 3", async ({ page }) => {
  await openPage(page, "/conhecimento", "Conhecimento");
  await expect(page.getByRole("heading", { name: "Chega na fase 3" })).toBeVisible();
});

test("rota desconhecida mostra 404 com caminho de volta", async ({ page }) => {
  await page.goto("/rota/que/nao/existe");
  await expect(page.getByRole("heading", { level: 1, name: "Página não encontrada" })).toBeVisible();
  await page.getByRole("link", { name: "Voltar para os agentes" }).click();
  await expect(page).toHaveURL(/\/agentes$/);
});
