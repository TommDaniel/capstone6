import { expect, test } from "../../support/fixtures";
import type { Page } from "@playwright/test";
import { onlyRunsOf, openPage } from "../../support/page";
import { onlyApprovalsOf, runScenario, startScenario, waitForStatus } from "../../support/runs";

/**
 * Regressão visual (ADR 0007): se uma mudança de CSS/layout altera uma tela sem querer, o pixel
 * diff quebra o teste. Determinismo:
 *  - só os agentes semente, com o runtime (modelo/effort/modo/limite) de fábrica: outro teste edita
 *    o effort de uma semente e restaura; o snapshot não pode depender de quando isso acontece;
 *  - aprovações e lista de runs filtradas pelos runs do próprio teste (contador da navegação estável);
 *  - animações desligadas e `prefers-reduced-motion: reduce` (pulsos, spotlight, Motion);
 *  - datas, durações, ids de run e tempos relativos mascarados (mudam a cada execução);
 *  - tema escuro (padrão do produto), fuso e locale fixos no config.
 * Baselines por projeto: `desktop` (1440x900) e `mobile` (Pixel 7).
 */
test.use({ colorScheme: "dark" });

/** Runtime de fábrica das sementes (apps/api/database/seeders/agents.rs). */
const SEED_RUNTIME: Record<string, Record<string, unknown>> = {
  maestro: { model: "deepseek/deepseek-v4.1-flash", effort: "medium", mode: "loop", max_iterations: 6, provider_prefs: {} },
  pesquisador: { model: "google/gemini-3.5-flash-lite", effort: "low", mode: "loop", max_iterations: 8, provider_prefs: {} },
  operador: { model: "openai/gpt-6-luna", effort: "low", mode: "loop", max_iterations: 8, provider_prefs: {} },
  revisor: { model: "anthropic/claude-haiku-5.5", effort: "low", mode: "single_shot", max_iterations: 1, provider_prefs: {} },
};

async function factorySeedRuntime(page: Page) {
  await page.route(/\/api\/agents\/(maestro|pesquisador|operador|revisor)$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const agent = (await response.json()) as { slug: string };
    await route.fulfill({ response, json: { ...agent, ...SEED_RUNTIME[agent.slug] } });
  });
}

let myRuns: number[] = [];

test.beforeEach(async ({ page }) => {
  myRuns = [];
  await page.emulateMedia({ reducedMotion: "reduce" });
  // = onlySeedAgents + runtime de fábrica num handler só (route.fetch() não passa por outros handlers)
  await page.route(/\/api\/agents(\?.*)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const agents = (await response.json()) as Array<{ slug: string; is_seed: boolean }>;
    await route.fulfill({ response, json: agents.filter((a) => a.is_seed).map((a) => ({ ...a, ...SEED_RUNTIME[a.slug] })) });
  });
  await factorySeedRuntime(page);
  await onlyApprovalsOf(page, () => myRuns);
});

/** Datas no formato pt-BR (17/12/2026, 18:06:01) mudam a cada seed: viram uma tarja. */
function volatileDates(page: Page) {
  return [page.getByRole("definition").filter({ hasText: /\d{2}\/\d{2}\/\d{4}/ })];
}

/** Tudo que muda entre execuções na tela de run: id, "iniciado há…", durações, datas, "há N segundos". */
function volatileRun(page: Page) {
  return [
    ...volatileDates(page),
    page.getByRole("heading", { level: 1 }),
    page.getByText(/· iniciado /),
    page.getByText(/^\d+([.,]\d+)?\s?(ms|s|min)$/),
    page.getByText(/^pedido por /),
  ];
}

test("agentes", async ({ page }) => {
  await openPage(page, "/agentes", "Agentes");
  await expect(page.getByRole("list", { name: "Agentes" }).getByRole("article")).toHaveCount(4);
  await expect(page).toHaveScreenshot("agentes.png", { fullPage: true, mask: volatileDates(page) });
});

test("detalhe do maestro", async ({ page }) => {
  await openPage(page, "/agentes/maestro", "Maestro");
  await expect(page.getByRole("list", { name: "Tools do agente" }).getByRole("listitem")).toHaveCount(2);
  await expect(page).toHaveScreenshot("agente-maestro.png", { fullPage: true, mask: volatileDates(page) });
});

test("runs vazio", async ({ page }) => {
  await onlyRunsOf(page, () => []);
  await openPage(page, "/runs", "Runs");
  await expect(page.getByRole("heading", { name: "O ledger ainda está vazio" })).toBeVisible();
  await expect(page).toHaveScreenshot("runs-vazio.png", { fullPage: true, mask: volatileDates(page) });
});

test("run concluído (#calc)", async ({ page, request }) => {
  const run = await runScenario(request, "calc");
  myRuns.push(run.id);
  await openPage(page, `/runs/${run.id}`, `Run #${run.id}`);
  await expect(page.getByRole("region", { name: "Detalhes" })).toContainText("Concluído");
  await expect(page.getByRole("button", { name: /^Ver payload do step/ })).toHaveCount(8);
  await expect(page).toHaveScreenshot("run-concluido-calc.png", { fullPage: true, mask: volatileRun(page) });
});

test("run aguardando aprovação (#ticket)", async ({ page, request, trackRun }) => {
  const queued = await startScenario(request, "ticket");
  trackRun(queued.id);
  myRuns.push(queued.id);
  await waitForStatus(request, queued.id, ["awaiting_approval"]);
  await openPage(page, `/runs/${queued.id}`, `Run #${queued.id}`);
  await expect(page.getByRole("region", { name: "Aprovação pendente deste run" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Ao vivo" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Aprovações (1 pendente)" }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Ver payload do step/ })).toHaveCount(5);
  await expect(page).toHaveScreenshot("run-aguardando-aprovacao.png", { fullPage: true, mask: volatileRun(page) });
});
