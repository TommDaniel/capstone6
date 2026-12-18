import type { Locator, Page } from "@playwright/test";
import { API_URL, JSON_HEADERS, uniqueAgentName } from "../../support/api";
import { expect, test } from "../../support/fixtures";
import { openPage } from "../../support/page";

/**
 * Formulário de agente (fase 2): criar agente dinâmico pelo painel escolhendo modelo/effort/provedor
 * (ADR 0008: trocar de modelo é configuração, sem deploy) e editar o runtime de uma semente.
 */

const effortOptions = (page: Page) => page.getByRole("group", { name: "Effort (raciocínio)" }).getByRole("radio");

async function chooseModel(page: Page, optionName: RegExp) {
  await page.getByRole("combobox", { name: "Modelo" }).click();
  await page.getByRole("listbox", { name: "Modelos" }).getByRole("option", { name: optionName }).click();
}

async function fillIdentity(page: Page, name: string) {
  await page.getByRole("textbox", { name: "Nome" }).fill(name);
  await page.getByRole("textbox", { name: "Descrição" }).fill("Agente criado pelo E2E pelo formulário do painel.");
  await page.getByRole("textbox", { name: "Instruções (system prompt)" }).fill("Você é um agente de teste. Responda curto, em português.");
  await page.getByRole("list", { name: "Tools disponíveis" }).getByRole("checkbox", { name: /^calculator / }).check();
}

/**
 * Marca um radio pelo teclado (foco + Espaço), como quem navega sem mouse. Por quê: os radios do
 * design system são `<input class="sr-only">` dentro do `<label>`; o `check()` do Playwright vê o
 * label "interceptando" o clique no input de 1 px. O teclado exercita o mesmo controle nativo.
 */
async function pick(radio: Locator) {
  await radio.focus();
  await radio.press("Space");
  await expect(radio).toBeChecked();
}

const slugFromUrl = (page: Page) => new URL(page.url()).pathname.split("/").pop()!;

test("critério criar agentes: formulário com combobox de modelo e effort filtrado → aparece na lista → executa", async ({ page }) => {
  const name = uniqueAgentName("QA Form");
  await openPage(page, "/agentes/novo", "Novo agente");
  await fillIdentity(page, name);

  // Effort filtrado pelo modelo (supported_efforts do GET /api/models)
  await expect(page.getByRole("combobox", { name: "Modelo" })).toHaveValue(/Automático \(JEV Router\)/);
  await expect(effortOptions(page)).toHaveCount(7); // JEV: null = todos
  await chooseModel(page, /^DeepSeek V4\.1 Flash/);
  // efforts reais do GET /models (17/12/2026): DeepSeek aceita none/low/high/max (sem "médio")
  await expect(effortOptions(page)).toHaveCount(4);
  await expect(page.getByRole("radio", { name: "médio" })).toHaveCount(0);
  await chooseModel(page, /^GPT-6 Luna/);
  await expect(effortOptions(page)).toHaveCount(6);
  await expect(page.getByRole("radio", { name: "mínimo" })).toHaveCount(0);
  await pick(page.getByRole("radio", { name: "sem raciocínio" }));

  // busca no combobox filtra a lista
  await page.getByRole("combobox", { name: "Modelo" }).fill("gemini");
  await expect(page.getByRole("listbox", { name: "Modelos" }).getByRole("option")).toHaveCount(1);
  await page.getByRole("combobox", { name: "Modelo" }).press("Escape");
  // Esc fecha a lista e volta a mostrar o modelo escolhido (a busca não troca a escolha)
  await expect(page.getByRole("combobox", { name: "Modelo" })).toHaveValue("openai/gpt-6-luna");
  await expect(page.getByRole("radio", { name: "sem raciocínio" })).toBeChecked();

  await pick(page.getByRole("group", { name: "Priorizar" }).getByRole("radio", { name: "Menor preço" }));
  await page.getByRole("button", { name: "Criar agente" }).click();

  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const slug = slugFromUrl(page);
  const saved = await (await page.request.get(`${API_URL}/api/agents/${slug}`, { headers: JSON_HEADERS })).json();
  expect(saved).toMatchObject({ name, model: "openai/gpt-6-luna", effort: "none", tools: ["calculator"], is_seed: false, provider_prefs: { sort: "price" } });

  await openPage(page, "/agentes", "Agentes");
  await expect(page.getByRole("list", { name: "Agentes" }).getByRole("article", { name })).toBeVisible();

  // executar o agente novo: o harness usa o modelo/effort escolhidos
  await page.getByRole("link", { name, exact: true }).click();
  await page.getByRole("button", { name: `Executar ${name}` }).click();
  const dialog = page.getByRole("dialog", { name: `Executar ${name}` });
  await dialog.getByRole("textbox", { name: "Pedido" }).fill("Olá, se apresente.");
  await dialog.getByRole("button", { name: "Executar", exact: true }).click();
  await expect(page).toHaveURL(/\/runs\/\d+$/);
  await expect(page.getByRole("region", { name: "Detalhes" })).toContainText("Concluído");
  const llm = page.getByRole("list", { name: "Linha do tempo dos steps" }).getByRole("listitem").filter({ hasText: "Chamada ao LLM" });
  await expect(llm.getByRole("definition").filter({ hasText: "openai/gpt-6-luna" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Resposta" })).toContainText(slug);

  // apagar: com run no ledger a API recusa (409) e o painel explica
  await page.goto(`/agentes/${slug}/editar`);
  await page.getByRole("button", { name: "Excluir agente" }).click();
  const confirm = page.getByRole("dialog", { name: `Excluir ${name}?` });
  await confirm.getByRole("button", { name: "Excluir definitivamente" }).click();
  await expect(confirm.getByRole("alert")).toBeVisible();
  await confirm.getByRole("button", { name: "Manter agente" }).click();
  // (o agente fica: o ledger é só de inserção. Limpeza manual documentada no e2e/README.)
});

test("critério criar agentes: criar pelo formulário e apagar pela zona de exclusão (sem runs)", async ({ page, trackAgent }) => {
  const name = uniqueAgentName("QA Form");
  await openPage(page, "/agentes/novo", "Novo agente");
  await fillIdentity(page, name);
  await chooseModel(page, /^Claude Haiku 5\.5/);
  await page.getByRole("button", { name: "Criar agente" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const slug = slugFromUrl(page);
  trackAgent(slug);

  await page.getByRole("link", { name: "Editar" }).click();
  await page.getByRole("button", { name: "Excluir agente" }).click();
  const confirm = page.getByRole("dialog", { name: `Excluir ${name}?` });
  await confirm.getByRole("button", { name: "Excluir definitivamente" }).click();
  await expect(page).toHaveURL(/\/agentes$/);
  await expect(page.getByRole("list", { name: "Agentes" }).getByRole("article", { name })).toHaveCount(0);
  expect((await page.request.get(`${API_URL}/api/agents/${slug}`, { headers: JSON_HEADERS })).status()).toBe(404);
});

test("formulário: validação no cliente impede criar sem nome", async ({ page }) => {
  await openPage(page, "/agentes/novo", "Novo agente");
  await page.getByRole("button", { name: "Criar agente" }).click();
  await expect(page).toHaveURL(/\/agentes\/novo$/);
  await expect(page.getByRole("textbox", { name: "Nome" })).toHaveAttribute("aria-invalid", "true");
});

test("critério um modelo por agente: editar semente deixa campos do código só leitura e salva o effort", async ({ page, request }, testInfo) => {
  // Cada projeto edita uma semente diferente: desktop e mobile rodam em paralelo.
  const seed = testInfo.project.name === "mobile"
    ? { slug: "pesquisador", name: "Pesquisador", from: "low", to: "medium", label: "médio" }
    : { slug: "revisor", name: "Revisor", from: "low", to: "high", label: "alto" };
  try {
    await openPage(page, `/agentes/${seed.slug}/editar`, `Editar ${seed.name}`);
    const form = page.getByRole("form", { name: "Salvar alterações" });
    await expect(form.getByRole("note")).toContainText("Agente semente.");
    await expect(form.getByRole("textbox", { name: "Nome" })).not.toBeEditable();
    await expect(form.getByRole("textbox", { name: "Instruções (system prompt)" })).not.toBeEditable();
    await expect(form.getByRole("textbox", { name: "Descrição" })).not.toBeEditable();
    await expect(form.getByRole("combobox", { name: "Papel" })).toBeDisabled();
    for (const box of await form.getByRole("list", { name: "Tools disponíveis" }).getByRole("checkbox").all()) await expect(box).toBeDisabled();
    // runtime continua editável
    await expect(form.getByRole("combobox", { name: "Modelo" })).toBeEditable();

    await pick(form.getByRole("group", { name: "Effort (raciocínio)" }).getByRole("radio", { name: seed.label, exact: true }));
    await expect(page.getByText("Alterações não salvas")).toBeVisible();
    await page.getByRole("button", { name: "Salvar alterações" }).click();

    await expect(page).toHaveURL(new RegExp(`/agentes/${seed.slug}$`));
    await expect(page.getByRole("heading", { level: 1, name: seed.name })).toBeVisible();
    const saved = await (await request.get(`${API_URL}/api/agents/${seed.slug}`, { headers: JSON_HEADERS })).json();
    expect(saved.effort).toBe(seed.to);
  } finally {
    const res = await request.put(`${API_URL}/api/agents/${seed.slug}`, { headers: JSON_HEADERS, data: { effort: seed.from } });
    expect(res.status(), await res.text()).toBe(200);
  }
});

test("combobox de modelo: reabrir depois do Esc não traz de volta a busca antiga", async ({ page }) => {
  await openPage(page, "/agentes/novo", "Novo agente");
  const combo = page.getByRole("combobox", { name: "Modelo" });
  await chooseModel(page, /^GPT-6 Luna/);
  await combo.fill("gemini");
  await expect(page.getByRole("listbox", { name: "Modelos" }).getByRole("option")).toHaveCount(1);
  await combo.press("Escape");
  await expect(combo).toHaveValue("openai/gpt-6-luna");
  await combo.click();
  // esperado (APG combobox): a lista reabre completa, sem o filtro "gemini" de antes
  await expect(page.getByRole("listbox", { name: "Modelos" }).getByRole("option")).toHaveCount(5, { timeout: 3_000 });
});
