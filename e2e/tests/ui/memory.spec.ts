import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "../../support/fixtures";
import { type MemoryJson, qaCode } from "../../support/knowledge";
import { onlySeedAgents, openPage } from "../../support/page";
import { firstStep, onlyApprovalsOf, startRun, waitForStatus } from "../../support/runs";

/**
 * Memória (fase 3) vista no painel: fatos de longo prazo do agente (cadastrar, esquecer, origem no
 * run), recall no run seguinte, "Continuar conversa" (memória soft) e PII mascarada na aprovação.
 * desktop e mobile rodam em paralelo: os fatos de cada projeto falam de assuntos diferentes (a
 * deduplicação por similaridade >= 0.92 não pode juntar os dois) e levam um código aleatório.
 */
const FACTS = {
  desktop: {
    manual: "O ambiente de staging Orion reinicia toda segunda-feira às 6h",
    learned: "A sala de reuniões Colmeia-Azul fica no terceiro andar, ao lado da copa",
    question: "onde fica a sala de reuniões Colmeia-Azul?",
  },
  mobile: {
    manual: "A biblioteca de ícones oficial do time é a Lucide, com a versão fixada no package.json",
    learned: "O estacionamento do bloco B fecha às 22h e a cancela usa o crachá verde",
    question: "a que horas fecha o estacionamento do bloco B?",
  },
} as const;

const factsOf = (testInfo: TestInfo) => FACTS[testInfo.project.name as keyof typeof FACTS] ?? FACTS.desktop;
const memoryRegion = (page: Page) => page.getByRole("region", { name: "Memória de longo prazo" });
const runIdFromUrl = (page: Page) => Number(new URL(page.url()).pathname.split("/").pop());

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await onlySeedAgents(page);
});

test("critério memória hard: cadastrar fato pela UI (PII mascarada), recusar duplicata e esquecer com confirmação", async ({ page, trackMemory }, testInfo) => {
  const code = qaCode();
  const fact = `${factsOf(testInfo).manual} (código ${code}); dúvidas com ops.${code.toLowerCase()}@colmeia.dev`;
  await openPage(page, "/agentes/revisor", "Revisor");
  const region = memoryRegion(page);
  const form = region.getByRole("form", { name: "Adicionar fato" });

  const created = page.waitForResponse((r) => r.url().endsWith("/api/memories") && r.request().method() === "POST");
  await form.getByRole("textbox", { name: "Novo fato" }).fill(fact);
  await form.getByRole("button", { name: "Lembrar fato" }).click();
  const res = await created;
  expect(res.status()).toBe(201);
  const memory = (await res.json()) as MemoryJson;
  trackMemory(memory.id);

  const item = region.getByRole("list", { name: "Fatos lembrados" }).getByRole("listitem").filter({ hasText: `código ${code}` });
  await expect(item).toContainText("[e-mail oculto]");
  await expect(item).not.toContainText("@colmeia.dev");
  await expect(item).toContainText("cadastro manual");
  await expect(form.getByRole("textbox", { name: "Novo fato" })).toHaveValue("");

  // duplicata: a API responde 422 e a mensagem aparece no campo
  await form.getByRole("textbox", { name: "Novo fato" }).fill(memory.content);
  await form.getByRole("button", { name: "Lembrar fato" }).click();
  await expect(form.getByRole("textbox", { name: "Novo fato" })).toHaveAttribute("aria-invalid", "true");
  await expect(item).toHaveCount(1);

  // esquecer: confirmação em linha, foco em "Manter"; Manter preserva, Esquecer apaga
  await item.getByRole("button", { name: /^Esquecer: / }).click();
  const confirm = item.getByRole("group", { name: /^Confirmar: esquecer “/ });
  await expect(confirm.getByRole("button", { name: "Manter" })).toBeFocused();
  await confirm.getByRole("button", { name: "Manter" }).click();
  await expect(confirm).toBeHidden();
  await expect(item.getByRole("button", { name: /^Esquecer: / })).toBeFocused();

  await item.getByRole("button", { name: /^Esquecer: / }).click();
  const deleted = page.waitForResponse((r) => r.request().method() === "DELETE" && r.url().includes("/api/memories/"));
  await item.getByRole("group", { name: /^Confirmar: esquecer “/ }).getByRole("button", { name: "Esquecer" }).click();
  expect((await deleted).status()).toBe(204);
  await expect(item).toHaveCount(0);
});

test("critério memória hard: fato do #lembrar aparece no agente com link para o run de origem; o run seguinte o lembra", async ({ page, request, trackMemory }, testInfo) => {
  const facts = factsOf(testInfo);
  const code = qaCode();
  const fact = `${facts.learned} (código ${code})`;
  const learned = await waitForStatus(request, (await startRun(request, { agent_slug: "pesquisador", input: `#lembrar ${fact}` })).id);
  trackMemory(firstStep(learned, "tool_result").payload.output.memory_id);

  await openPage(page, "/agentes/pesquisador", "Pesquisador");
  const item = memoryRegion(page).getByRole("list", { name: "Fatos lembrados" }).getByRole("listitem").filter({ hasText: `código ${code}` });
  await expect(item).toContainText(fact);
  await item.getByRole("link", { name: `Abrir run de origem #${learned.id}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Run #${learned.id}` })).toBeVisible();
  await expect(page.getByRole("list", { name: "Fatos guardados" })).toContainText(fact);

  // run seguinte: o harness traz o fato para o contexto (step Memória · "lembrou")
  const recalled = await waitForStatus(request, (await startRun(request, { agent_slug: "pesquisador", input: `#recordar ${facts.question} (${code})` })).id);
  await openPage(page, `/runs/${recalled.id}`, `Run #${recalled.id}`);
  await expect(page.getByRole("list", { name: "Fatos lembrados" })).toContainText(fact);
  await expect(page.getByRole("region", { name: "Resposta" })).toContainText(`Pelo que aprendi em runs anteriores: `);
  await expect(page.getByRole("region", { name: "Resposta" })).toContainText(fact);
});

test("critério memória soft: Continuar conversa cria o run seguinte com 'Continua o run #N' e a janela da conversa", async ({ page, request }) => {
  const first = await waitForStatus(request, (await startRun(request, { agent_slug: "operador", input: "#calc quanto é (12*7)+3?" })).id);
  await openPage(page, `/runs/${first.id}`, `Run #${first.id}`);

  const composer = page.getByRole("region", { name: "Continuar conversa" });
  // vazio: erro no campo, nenhum run novo
  await composer.getByRole("button", { name: "Continuar conversa" }).click();
  await expect(composer.getByRole("textbox", { name: "Próxima mensagem para Operador" })).toBeFocused();
  await expect(composer).toContainText("Escreva a próxima mensagem.");
  await expect(page).toHaveURL(new RegExp(`/runs/${first.id}$`));

  await composer.getByRole("textbox", { name: "Próxima mensagem para Operador" }).fill("#continuar e se fosse o dobro?");
  await composer.getByRole("button", { name: "Continuar conversa" }).click();
  await expect(page).not.toHaveURL(new RegExp(`/runs/${first.id}$`));
  await expect(page).toHaveURL(/\/runs\/\d+$/);
  const nextId = runIdFromUrl(page);
  expect(nextId).toBeGreaterThan(first.id);
  await expect(page.getByRole("heading", { level: 1, name: `Run #${nextId}` })).toBeVisible();

  const thread = page.getByRole("region", { name: "Conversa anterior" });
  await expect(thread.getByRole("link", { name: `Continua o run #${first.id}` })).toBeVisible();
  await expect(thread).toContainText("#calc quanto é (12*7)+3?");
  await expect(page.getByRole("link", { name: `Run anterior da conversa #${first.id}` })).toBeVisible();
  await expect(page.getByRole("region", { name: "Detalhes" })).toContainText("Concluído");
  const window = page.getByRole("list", { name: "Trocas anteriores" });
  await expect(window.getByRole("listitem")).toHaveCount(2);
  await expect(window.getByRole("listitem").first()).toContainText("Usuário: #calc quanto é (12*7)+3?");
  await expect(page.getByRole("region", { name: "Resposta" })).toContainText('Continuando a nossa conversa: antes você disse "#calc quanto é (12*7)+3?"');

  await thread.getByRole("link", { name: `Continua o run #${first.id}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Run #${first.id}` })).toBeVisible();
});

test("critério governança: #chamado-com-contato mostra o contato mascarado na aprovação e no ledger", async ({ page, request, trackRun }) => {
  const queued = await startRun(request, { agent_slug: "operador", input: "#chamado-com-contato abrir chamado do deploy" });
  trackRun(queued.id);
  await waitForStatus(request, queued.id, ["awaiting_approval"]);
  await onlyApprovalsOf(page, () => [queued.id]);

  await openPage(page, `/runs/${queued.id}`, `Run #${queued.id}`);
  const card = page.getByRole("region", { name: "Aprovação pendente deste run" });
  await expect(card).toContainText("[e-mail oculto]");
  await expect(card).toContainText("[telefone oculto]");
  await expect(page.getByRole("main")).not.toContainText("maria.souza@empresa.com.br");
  await expect(page.getByRole("main")).not.toContainText("98765-4321");

  await openPage(page, "/aprovacoes", "Aprovações");
  const pending = page.getByRole("list", { name: "Aprovações pendentes" }).getByRole("article");
  await expect(pending).toHaveCount(1);
  await expect(pending).toContainText("[e-mail oculto]");
  await expect(pending).not.toContainText("maria.souza@empresa.com.br");
});
