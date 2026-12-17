import AxeBuilder from "@axe-core/playwright";
import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "../../support/fixtures";
import { onlySeedAgents, openPage } from "../../support/page";
import { onlyApprovalsOf, runScenario, startScenario, waitForStatus } from "../../support/runs";

/**
 * axe nas telas novas da fase 2 (mesmo critério do a11y.spec: WCAG 2.x A/AA + best-practice, falha em
 * `serious`/`critical`), nos dois temas: diálogo aberto, run com steps (loop com tool e multi-agente),
 * run aguardando aprovação, página Aprovações com pendência e formulário de agente (novo e semente).
 */
const BLOCKING = new Set(["serious", "critical"]);

/**
 * Espera as animações de entrada terminarem antes do axe. Por quê: com `prefers-reduced-motion`, o
 * Motion desliga deslocamentos mas ainda faz o fade de opacidade da cascata da linha do tempo; o axe
 * mediria o contraste de um texto ainda semitransparente (falso positivo de `color-contrast`).
 * Sem sleep: espera até não existir animação rodando (`document.getAnimations()`) nem opacidade
 * inline < 1.
 */
async function waitForAnimationsToSettle(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const running = document.getAnimations().filter((a) => a.playState === "running").length;
        const fading = [...document.querySelectorAll<HTMLElement>("[style*='opacity']")].filter((el) => Number(el.style.opacity) < 1).length;
        return running + fading;
      }),
    )
    .toBe(0);
}

async function expectNoSeriousViolations(page: Page, testInfo: TestInfo, label: string) {
  await waitForAnimationsToSettle(page);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const summary = results.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => n.target.join(" ")) }));
  await testInfo.attach("axe-violations.json", { body: JSON.stringify(summary, null, 2), contentType: "application/json" });
  expect(summary.filter((v) => v.impact && BLOCKING.has(v.impact)), `Violações sérias/críticas em ${label}`).toEqual([]);
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`tema ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("colmeia-theme", t), theme);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await onlySeedAgents(page);
    });

    test("diálogo Executar agente aberto sem violações sérias", async ({ page }, testInfo) => {
      await openPage(page, "/agentes", "Agentes");
      await page.getByRole("button", { name: "Executar agente" }).click();
      await expect(page.getByRole("dialog", { name: "Executar agente" })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "diálogo");
    });

    test("run concluído com steps (#calc) sem violações sérias", async ({ page, request }, testInfo) => {
      const run = await runScenario(request, "calc");
      await openPage(page, `/runs/${run.id}`, `Run #${run.id}`);
      await expect(page.getByRole("button", { name: /^Ver payload do step/ })).toHaveCount(8);
      await page.getByRole("button", { name: "Ver payload do step 5" }).click(); // payload expandido também
      await expectNoSeriousViolations(page, testInfo, "run #calc");
    });

    test("run multi-agente (#delegar: roteador, handoff, árvore) sem violações sérias", async ({ page, request }, testInfo) => {
      const run = await runScenario(request, "delegar");
      await openPage(page, `/runs/${run.id}`, `Run #${run.id}`);
      await expect(page.getByRole("region", { name: "Árvore do pedido" })).toBeVisible();
      await expect(page.getByRole("meter", { name: "Confiança do roteador" })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "run #delegar");
    });

    test("run aguardando aprovação com cartão inline (e negação aberta) sem violações sérias", async ({ page, request, trackRun }, testInfo) => {
      const run = await startScenario(request, "ticket");
      trackRun(run.id);
      await waitForStatus(request, run.id, ["awaiting_approval"]);
      await onlyApprovalsOf(page, () => [run.id]);
      await openPage(page, `/runs/${run.id}`, `Run #${run.id}`);
      const card = page.getByRole("region", { name: "Aprovação pendente deste run" });
      await card.getByRole("button", { name: "Negar" }).click();
      await expect(card.getByRole("textbox", { name: /Motivo da negação/ })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "run aguardando aprovação");
    });

    test("página Aprovações com pendência sem violações sérias", async ({ page, request, trackRun }, testInfo) => {
      const run = await startScenario(request, "ticket");
      trackRun(run.id);
      await waitForStatus(request, run.id, ["awaiting_approval"]);
      await onlyApprovalsOf(page, () => [run.id]);
      await openPage(page, "/aprovacoes", "Aprovações");
      await expect(page.getByRole("list", { name: "Aprovações pendentes" }).getByRole("article")).toHaveCount(1);
      await expectNoSeriousViolations(page, testInfo, "aprovações");
    });

    test("formulário Novo agente (lista de modelos aberta) sem violações sérias", async ({ page }, testInfo) => {
      await openPage(page, "/agentes/novo", "Novo agente");
      await page.getByRole("combobox", { name: "Modelo" }).click();
      await expect(page.getByRole("listbox", { name: "Modelos" })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "novo agente");
    });

    test("formulário Editar semente (campos somente leitura) sem violações sérias", async ({ page }, testInfo) => {
      await openPage(page, "/agentes/maestro/editar", "Editar Maestro");
      await expectNoSeriousViolations(page, testInfo, "editar semente");
    });
  });
}
