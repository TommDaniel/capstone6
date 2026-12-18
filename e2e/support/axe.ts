import AxeBuilder from "@axe-core/playwright";
import type { Page, TestInfo } from "@playwright/test";
import { expect } from "@playwright/test";

/** Critério de falha do axe (REGRAS §3): só `serious`/`critical` derrubam; o resto vai para o anexo. */
const BLOCKING = new Set(["serious", "critical"]);

/**
 * Espera as animações de entrada terminarem antes do axe. Por quê: com `prefers-reduced-motion`, o
 * Motion desliga deslocamentos mas ainda faz o fade de opacidade da cascata da linha do tempo; o axe
 * mediria o contraste de um texto ainda semitransparente (falso positivo de `color-contrast`).
 * Sem sleep: espera até não existir animação rodando (`document.getAnimations()`) nem opacidade
 * inline < 1 fora de decoração `aria-hidden`.
 */
export async function waitForAnimationsToSettle(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const running = document.getAnimations().filter((a) => a.playState === "running").length;
        // decoração com opacidade fixa (favo do estado vazio) fica fora: é aria-hidden e o axe não a mede
        const fading = [...document.querySelectorAll<HTMLElement>("[style*='opacity']")]
          .filter((el) => !el.closest("[aria-hidden='true']"))
          .filter((el) => Number(el.style.opacity) < 1).length;
        return running + fading;
      }),
    )
    .toBe(0);
}

/** axe com WCAG 2.0/2.1/2.2 A+AA + best-practice; anexa todas as violações e falha nas sérias. */
export async function expectNoSeriousViolations(page: Page, testInfo: TestInfo, label: string) {
  await waitForAnimationsToSettle(page);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const summary = results.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => n.target.join(" ")) }));
  await testInfo.attach("axe-violations.json", { body: JSON.stringify(summary, null, 2), contentType: "application/json" });
  expect(summary.filter((v) => v.impact && BLOCKING.has(v.impact)), `Violações sérias/críticas em ${label}`).toEqual([]);
}
