import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { onlySeedAgents, openPage } from "../../support/page";

/**
 * Acessibilidade automática com axe-core (WCAG 2.0/2.1/2.2 A e AA) em cada tela principal,
 * nos dois temas. Critério de falha: violações `serious` ou `critical` (REGRAS §3).
 * Violações `minor`/`moderate` não derrubam o teste, mas vão para o anexo do relatório HTML.
 */
const PAGES = [
  { path: "/agentes", heading: "Agentes" },
  { path: "/agentes/maestro", heading: "Maestro" },
  { path: "/runs", heading: "Runs" },
  { path: "/aprovacoes", heading: "Aprovações" },
  { path: "/conhecimento", heading: "Conhecimento" },
  { path: "/rota-inexistente", heading: "Página não encontrada" },
] as const;

const BLOCKING = new Set(["serious", "critical"]);

for (const theme of ["dark", "light"] as const) {
  test.describe(`tema ${theme}`, () => {
    for (const target of PAGES) {
      test(`${target.path} sem violações sérias`, async ({ page }, testInfo) => {
        await page.addInitScript((t) => localStorage.setItem("colmeia-theme", t), theme);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await onlySeedAgents(page);
        await openPage(page, target.path, target.heading);

        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
          .analyze();

        const summary = results.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: v.nodes.map((n) => n.target.join(" ")),
        }));
        await testInfo.attach("axe-violations.json", { body: JSON.stringify(summary, null, 2), contentType: "application/json" });

        const blocking = summary.filter((v) => v.impact && BLOCKING.has(v.impact));
        expect(blocking, `Violações sérias/críticas em ${target.path} (${theme})`).toEqual([]);
      });
    }
  });
}
