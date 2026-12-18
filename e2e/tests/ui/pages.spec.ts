import { expect, test } from "@playwright/test";
import { onlyDocumentsOf } from "../../support/knowledge";
import { onlyRunsOf, openPage } from "../../support/page";
import { onlyApprovalsOf, runScenario } from "../../support/runs";

/** Estados vazios precisam ser honestos e ensinar o que vai existir. */
test("runs: ledger vazio com filtros e convite para conhecer os agentes", async ({ page }) => {
  // o banco de dev já tem runs: a lista é filtrada para nenhum (estado vazio determinístico)
  await onlyRunsOf(page, () => []);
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

test("aprovações sem pendências: estado vazio e navegação sem contador", async ({ page }) => {
  await onlyApprovalsOf(page, () => []);
  await openPage(page, "/aprovacoes", "Aprovações");
  await expect(page.getByRole("heading", { name: "Nada esperando por você" })).toBeVisible();
  await expect(page.getByRole("link", { name: /pendentes?\)/ })).toHaveCount(0);
});

test("runs: lista mostra o run criado com agente, pedido e status, e abre o detalhe", async ({ page, request }) => {
  const run = await runScenario(request, "calc");
  await onlyRunsOf(page, () => [run.id]);
  await openPage(page, "/runs", "Runs");
  const row = page.getByRole("list", { name: "Runs" }).getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(`#${run.id}`);
  await expect(row).toContainText("#calc quanto é (12*7)+3?");
  await expect(row).toContainText("Concluído");
  await row.getByRole("link", { name: "Operador" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Run #${run.id}` })).toBeVisible();
});

test("conhecimento vazio: convite leva o foco ao formulário de ingestão (fase 3)", async ({ page }) => {
  // a base é global e outros testes ingerem em paralelo: a lista real é filtrada para nenhum documento
  await onlyDocumentsOf(page, () => []);
  await openPage(page, "/conhecimento", "Conhecimento");
  await expect(page.getByRole("heading", { name: "A base ainda está vazia" })).toBeVisible();
  await page.getByRole("button", { name: "Adicionar o primeiro documento" }).click();
  await expect(page.getByRole("complementary", { name: "Ingestão" }).getByRole("textbox", { name: "Título" })).toBeFocused();
});

test("rota desconhecida mostra 404 com caminho de volta", async ({ page }) => {
  await page.goto("/rota/que/nao/existe");
  await expect(page.getByRole("heading", { level: 1, name: "Página não encontrada" })).toBeVisible();
  await page.getByRole("link", { name: "Voltar para os agentes" }).click();
  await expect(page).toHaveURL(/\/agentes$/);
});
