import { test, expect } from "../../support/fixtures";
import { API_URL, JSON_HEADERS } from "../../support/api";

/**
 * Prova ponta a ponta: o agente nasce na API (Postgres) e aparece no painel servido pelo nginx,
 * sem mock nenhum. Se o front, o CORS, a API ou o banco quebrarem, este teste quebra.
 */
test("agente criado pela API aparece na lista e no detalhe do painel", async ({ page, createAgent }) => {
  const agent = await createAgent({ model: "mistralai/mistral-small-e2e", tools: ["calculator", "fetch_url"], mode: "loop", max_iterations: 4 });

  await page.goto("/agentes");
  const card = page.getByRole("list", { name: "Agentes" }).getByRole("article", { name: agent.name });
  await expect(card).toBeVisible();
  await expect(card.getByRole("definition").filter({ hasText: "mistralai/mistral-small-e2e" })).toBeVisible();
  await expect(card.getByRole("list", { name: "Características" })).not.toContainText("semente");

  await card.getByRole("link", { name: agent.name }).click();
  await expect(page).toHaveURL(new RegExp(`/agentes/${agent.slug}$`));
  await expect(page.getByRole("heading", { level: 1, name: agent.name })).toBeVisible();
  await expect(page.getByRole("list", { name: "Tools do agente" }).getByRole("listitem")).toHaveText(["calculator", "fetch_url"]);
  await expect(page.getByRole("meter", { name: "Máximo de iterações: 4 de 12" })).toBeVisible();
});

test("agente editado pela API reflete no painel após reload", async ({ page, request, createAgent }) => {
  const agent = await createAgent();
  await page.goto(`/agentes/${agent.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: agent.name })).toBeVisible();

  const res = await request.put(`${API_URL}/api/agents/${agent.slug}`, { headers: JSON_HEADERS, data: { model: "qwen/qwen-e2e-editado" } });
  expect(res.status()).toBe(200);

  await page.reload();
  await expect(page.getByRole("region", { name: "Modelo e limites" }).getByRole("definition").filter({ hasText: "qwen/qwen-e2e-editado" })).toBeVisible();
});

test("agente apagado pela API some do painel", async ({ page, request, createAgent }) => {
  const agent = await createAgent();
  expect((await request.delete(`${API_URL}/api/agents/${agent.slug}`)).status()).toBe(204);

  await page.goto(`/agentes/${agent.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: "Agente não encontrado" })).toBeVisible();
});
