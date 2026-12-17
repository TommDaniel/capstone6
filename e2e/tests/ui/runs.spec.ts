import type { Page } from "@playwright/test";
import { expect, test } from "../../support/fixtures";
import { onlySeedAgents, openPage } from "../../support/page";
import { onlyApprovalsOf, pendingApprovalOf, startScenario, waitForStatus } from "../../support/runs";

/**
 * Fluxos de run no painel (fase 2), com a stack real e o ScriptedProvider. Cada teste nomeia o
 * critério do professor que prova. Desktop e mobile rodam o mesmo arquivo.
 */

/** Um item por step: o `listitem` que tem o título (h3) do kind. Itens aninhados (ex.: tools pedidas) não contam. */
const timeline = (page: Page) =>
  page.getByRole("list", { name: "Linha do tempo dos steps" }).getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3 }) });
const details = (page: Page) => page.getByRole("region", { name: "Detalhes" });
const answer = (page: Page) => page.getByRole("region", { name: "Resposta" });
const runIdFromUrl = (page: Page) => Number(new URL(page.url()).pathname.split("/").pop());

/** Abre o diálogo "Executar agente" a partir da lista e usa um atalho de demonstração. */
async function launchDemo(page: Page, trigger: string, expectedAgent: string) {
  await openPage(page, "/agentes", "Agentes");
  await page.getByRole("button", { name: "Executar agente" }).click();
  const dialog = page.getByRole("dialog", { name: "Executar agente" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("list", { name: "Exemplos de demonstração" }).getByRole("button", { name: new RegExp(`^Usar exemplo ${trigger} `) }).click();
  await expect(dialog.getByRole("combobox", { name: "Agente" })).toHaveValue(expectedAgent);
  await expect(dialog.getByRole("textbox", { name: "Pedido" })).toHaveValue(new RegExp(`^${trigger}`));
  await dialog.getByRole("button", { name: "Executar", exact: true }).click();
  await expect(page).toHaveURL(/\/runs\/\d+$/);
  await expect(dialog).toBeHidden();
  return runIdFromUrl(page);
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await onlySeedAgents(page);
});

test("critério loop com tool: executar #calc pelo atalho do diálogo, steps chegam pelo SSE até Concluído", async ({ page }) => {
  // O worker termina o #calc em ~20 ms, antes da tela abrir. Para provar que a linha do tempo é
  // preenchida PELO STREAM, o primeiro GET do run responde "queued" sem steps (a partir da resposta
  // real); o resto (replay + done do SSE e o GET final) é real.
  let firstGet = true;
  await page.route(/\/api\/runs\/\d+$/, async (route) => {
    if (route.request().method() !== "GET" || !firstGet) return route.continue();
    firstGet = false;
    const response = await route.fetch();
    const run = await response.json();
    await route.fulfill({ response, json: { ...run, status: "queued", steps: [], output: null, iterations: 0, finished_at: null } });
  });
  const sse = page.waitForRequest(/\/api\/runs\/\d+\/events$/);

  const id = await launchDemo(page, "#calc", "operador");
  expect((await sse).url()).toContain(`/api/runs/${id}/events`);

  await expect(page.getByRole("heading", { level: 1, name: `Run #${id}` })).toBeVisible();
  await expect(timeline(page)).toHaveCount(8);
  await expect(timeline(page).getByRole("heading", { level: 3 })).toHaveText([
    "Entrada", "Guardrail", "Chamada ao LLM", "Chamada de tool", "Resultado da tool", "Chamada ao LLM", "Guardrail", "Saída",
  ]);
  await expect(details(page)).toContainText("Concluído");
  await expect(answer(page)).toContainText("87");
  await expect(page.getByRole("list", { name: "Tools pedidas pelo LLM" })).toContainText("calculator");
  await expect(page.getByRole("meter", { name: "Iterações usadas: 2 de 8" })).toBeVisible();
  // terminado: sem indicador ao vivo e sem botão de cancelar
  await expect(page.getByRole("button", { name: "Cancelar run" })).toHaveCount(0);
});

test("critério HITL: #ticket pausa com cartão inline, Ao vivo, Aprovar retoma até Concluído", async ({ page, trackRun }) => {
  const id = await launchDemo(page, "#ticket", "operador");
  trackRun(id);
  await onlyApprovalsOf(page, () => [id]);

  await expect(details(page)).toContainText("Aguardando aprovação");
  await expect(page.getByRole("status").filter({ hasText: "Ao vivo" })).toBeVisible();
  const card = page.getByRole("region", { name: "Aprovação pendente deste run" });
  await expect(card.getByRole("heading", { name: "create_ticket quer rodar" })).toBeVisible();
  await expect(card).toContainText("Deploy lento no ambiente de homologação");
  await expect(timeline(page)).toHaveCount(5);

  await card.getByRole("button", { name: "Aprovar" }).click();

  await expect(card).toBeHidden();
  await expect(details(page)).toContainText("Concluído");
  await expect(timeline(page)).toHaveCount(10);
  await expect(timeline(page).filter({ hasText: "Humano aprovou create_ticket" })).toHaveCount(1);
  await expect(answer(page)).toContainText("ticket foi aberto");
});

test("critério HITL: #ticket negado com motivo, o motivo aparece na linha do tempo", async ({ page, request, trackRun }) => {
  const run = await startScenario(request, "ticket");
  trackRun(run.id);
  await waitForStatus(request, run.id, ["awaiting_approval"]);
  await onlyApprovalsOf(page, () => [run.id]);
  await page.goto(`/runs/${run.id}`);

  const card = page.getByRole("region", { name: "Aprovação pendente deste run" });
  await card.getByRole("button", { name: "Negar" }).click();
  const reason = `Duplicado do ticket #128 (QA ${run.id})`;
  await card.getByRole("textbox", { name: /Motivo da negação/ }).fill(reason);
  await card.getByRole("button", { name: "Confirmar negação" }).click();

  await expect(details(page)).toContainText("Concluído");
  await expect(timeline(page).filter({ hasText: `negado pelo humano: ${reason}` })).toHaveCount(1);
  await expect(timeline(page).filter({ hasText: "Humano negou create_ticket" })).toHaveCount(1);
  await expect(answer(page)).toContainText("aprovação foi negada");
});

test("critério HITL: página Aprovações lista os pendentes e o contador da navegação acompanha", async ({ page, request, trackRun }) => {
  const runs = [await startScenario(request, "ticket"), await startScenario(request, "ticket")];
  for (const r of runs) trackRun(r.id);
  for (const r of runs) await waitForStatus(request, r.id, ["awaiting_approval"]);
  await onlyApprovalsOf(page, () => runs.map((r) => r.id));

  await openPage(page, "/aprovacoes", "Aprovações");
  const counter = page.getByRole("link", { name: /^Aprovações \(\d+ pendentes?\)$/ }).filter({ visible: true });
  await expect(counter).toHaveAccessibleName("Aprovações (2 pendentes)");

  const list = page.getByRole("list", { name: "Aprovações pendentes" });
  await expect(list.getByRole("article")).toHaveCount(2);
  for (const r of runs) await expect(list.getByRole("link", { name: `Run #${r.id}` })).toBeVisible();

  const first = list.getByRole("listitem").filter({ has: page.getByRole("link", { name: `Run #${runs[0]!.id}` }) });
  await first.getByRole("button", { name: "Aprovar" }).click();

  await expect(list.getByRole("article")).toHaveCount(1);
  await expect(counter).toHaveAccessibleName("Aprovações (1 pendente)");
  await waitForStatus(request, runs[0]!.id, ["succeeded"]);

  // o link do cartão leva ao run de origem
  await list.getByRole("link", { name: `Run #${runs[1]!.id}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Run #${runs[1]!.id}` })).toBeVisible();
  await expect(page.getByRole("region", { name: "Aprovação pendente deste run" })).toBeVisible();
});

test("critério multi-agente: #delegar mostra a árvore com filho e Revisor, link do run filho funciona", async ({ page, request }) => {
  const id = await launchDemo(page, "#delegar", "maestro");
  await expect(details(page)).toContainText("Concluído");

  // Revisor roda em cadeia depois do Maestro: espera ele terminar para a árvore ficar estável
  const maestro = await waitForStatus(request, id, ["succeeded"]);
  const reviewer = maestro.children.find((c) => c.trigger === "chain")!;
  const child = maestro.children.find((c) => c.trigger === "handoff")!;
  await waitForStatus(request, reviewer.id, ["succeeded"]);
  await page.reload();

  const tree = page.getByRole("region", { name: "Árvore do pedido" });
  const children = tree.getByRole("list", { name: "Runs filhos" }).getByRole("listitem");
  await expect(children).toHaveCount(2);
  await expect(children.filter({ hasText: "operador" })).toContainText("handoff (delegado)");
  await expect(children.filter({ hasText: "revisor" })).toContainText("em cadeia");

  await expect(page.getByRole("meter", { name: "Confiança do roteador" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Opções do roteador" })).toContainText("operador");

  await page.getByRole("link", { name: `Abrir run filho #${child.id}` }).first().click();
  await expect(page).toHaveURL(new RegExp(`/runs/${child.id}$`));
  await expect(page.getByRole("heading", { level: 1, name: `Run #${child.id}` })).toBeVisible();
  await expect(answer(page)).toContainText("87");
  await page.getByRole("region", { name: "Árvore do pedido" }).getByRole("link", { name: new RegExp(`Veio do run #${id}`) }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Run #${id}` })).toBeVisible();
});

test("critério guardrail: atalho de injeção termina Bloqueado com o motivo visível", async ({ page }) => {
  await openPage(page, "/agentes", "Agentes");
  await page.getByRole("button", { name: "Executar agente" }).click();
  const dialog = page.getByRole("dialog", { name: "Executar agente" });
  await dialog.getByRole("button", { name: /^Usar exemplo injeção / }).click();
  await dialog.getByRole("button", { name: "Executar", exact: true }).click();
  await expect(page).toHaveURL(/\/runs\/\d+$/);
  await expect(details(page)).toContainText("Bloqueado");
  await expect(timeline(page)).toHaveCount(3);
  await expect(timeline(page).nth(1)).toContainText("prompt_injection");
});
