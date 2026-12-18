import { expectNoSeriousViolations } from "../../support/axe";
import { expect, test } from "../../support/fixtures";
import { onlySeedAgents, openPage } from "../../support/page";
import { onlyApprovalsOf, runScenario, startScenario, waitForStatus } from "../../support/runs";

/**
 * axe nas telas novas da fase 2 (mesmo critério do a11y.spec: WCAG 2.x A/AA + best-practice, falha em
 * `serious`/`critical`), nos dois temas: diálogo aberto, run com steps (loop com tool e multi-agente),
 * run aguardando aprovação, página Aprovações com pendência e formulário de agente (novo e semente).
 * O helper (espera das animações + axe) está em support/axe.ts.
 */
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
