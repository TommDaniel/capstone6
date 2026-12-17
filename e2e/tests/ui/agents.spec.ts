import { expect, test } from "@playwright/test";
import { SEEDS } from "../../support/api";
import { onlySeedAgents, openPage } from "../../support/page";

/** Tela de agentes: o developer precisa ver, sem abrir código, quem faz o quê e com qual modelo. */
test.describe("lista de agentes", () => {
  test.beforeEach(async ({ page }) => {
    await onlySeedAgents(page);
    await openPage(page, "/agentes", "Agentes");
  });

  test("mostra os 4 cards de semente com papel e modelo", async ({ page }) => {
    const list = page.getByRole("list", { name: "Agentes" });
    await expect(list.getByRole("article")).toHaveCount(4);

    for (const seed of SEEDS) {
      const card = list.getByRole("article", { name: seed.name });
      await expect(card.getByRole("heading", { name: seed.name })).toBeVisible();
      await expect(card.getByText(seed.roleLabel, { exact: true }).first()).toBeVisible();
      await expect(card.getByRole("definition").filter({ hasText: seed.model })).toBeVisible();
      await expect(card.getByRole("list", { name: "Características" })).toContainText("semente");
    }
  });

  test("Executar agente abre o diálogo modal com foco no pedido; Esc fecha e devolve o foco", async ({ page }) => {
    const trigger = page.getByRole("button", { name: "Executar agente" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Executar agente" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "Pedido" })).toBeFocused();
    await expect(dialog.getByRole("list", { name: "Exemplos de demonstração" }).getByRole("button")).toHaveCount(7);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("Novo agente leva ao formulário", async ({ page }) => {
    await page.getByRole("link", { name: "Novo agente" }).click();
    await expect(page).toHaveURL(/\/agentes\/novo$/);
    await expect(page.getByRole("form", { name: "Criar agente" })).toBeVisible();
  });

  test("clicar no Maestro abre o detalhe com instruções, tools e cadeia", async ({ page }) => {
    await page.getByRole("link", { name: "Maestro", exact: true }).click();
    await expect(page).toHaveURL(/\/agentes\/maestro$/);
    await expect(page.getByRole("heading", { level: 1, name: "Maestro" })).toBeVisible();

    const instructions = page.getByRole("region", { name: "Instruções (system prompt)" });
    await expect(instructions).toContainText("Você é o Maestro");

    const tools = page.getByRole("list", { name: "Tools do agente" });
    await expect(tools.getByRole("listitem")).toHaveText(["delegate_to_agent", "recall_memory"]);

    const limits = page.getByRole("region", { name: "Modelo e limites" });
    await expect(limits.getByRole("meter", { name: "Máximo de iterações: 6 de 12" })).toBeVisible();
    const chain = limits.getByRole("link", { name: "dispara revisor ao terminar" });
    await expect(chain).toBeVisible();

    await chain.click();
    await expect(page.getByRole("heading", { level: 1, name: "Revisor" })).toBeVisible();
  });

  test("Ver runs do agente leva ao ledger já filtrado", async ({ page }) => {
    await page.getByRole("link", { name: "Maestro", exact: true }).click();
    await page.getByRole("link", { name: "Ver runs" }).click();
    await expect(page).toHaveURL(/\/runs\?agent=maestro$/);
    await expect(page.getByRole("combobox", { name: "Agente" })).toHaveValue("maestro");
  });
});

test("agente inexistente mostra estado de não encontrado", async ({ page }) => {
  await page.goto("/agentes/agente-que-nao-existe");
  await expect(page.getByRole("heading", { level: 1, name: "Agente não encontrado" })).toBeVisible();
  await expect(page.getByRole("heading", { name: 'Não existe agente "agente-que-nao-existe"' })).toBeVisible();
});
