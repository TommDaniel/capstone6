import { expect, test } from "../../support/fixtures";
import type { Page } from "@playwright/test";
import { type MemoryJson, ingestDocument, onlyDocumentsOf, onlyHitsOf, onlyMemoriesOf, postMemory } from "../../support/knowledge";
import { onlyRunsOf, openPage } from "../../support/page";
import { onlyApprovalsOf, runScenario, startRun, startScenario, waitForStatus } from "../../support/runs";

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
  // O id do run ("Run #1048") é mascarado, mas a LARGURA dele muda com os dígitos (fonte proporcional):
  // no mobile o selo de status ao lado quebra ou não de linha conforme o id. Dígitos tabulares deixam
  // todo id de 4 dígitos com a mesma largura; o layout real não muda.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "h1 { font-variant-numeric: tabular-nums; }";
      document.head.append(style);
    });
  });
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
  // memória de longo prazo vazia: o banco de dev pode ter fatos do Maestro (fase 3)
  await onlyMemoriesOf(page, () => []);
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

/* ------------------------------------------------------------------------------------------------
 * Fase 3: Conhecimento, memória do agente, run com RAG e run continuado.
 * Textos FIXOS (o snapshot compara pixels), mas por projeto: desktop e mobile rodam em paralelo
 * contra a mesma base e a deduplicação de fatos (similaridade >= 0.92) recusaria o mesmo fato duas
 * vezes no mesmo agente. Listas reais filtradas pelos ids do teste; tempos relativos e ids mascarados.
 * --------------------------------------------------------------------------------------------- */

const VISUAL_KNOWLEDGE = {
  desktop: {
    docs: [
      { title: "Manual do telescópio Sirius", source: "manuais/telescopio-sirius.md", content: "O telescópio Sirius só abre a cúpula com umidade abaixo de 80%. A lente principal é limpa com pincel de pelo de cabra uma vez por mês." },
      { title: "Escala do observatório", source: "https://example.com/escala-observatorio.md", content: "O turno da noite no observatório começa às 20h e termina às 4h, com duas pessoas por turno e pausa para café à meia-noite." },
    ],
    question: "quando a cúpula do telescópio pode ser aberta?",
    rag: { title: "Ficha do farol de Alcatraz", source: "fichas/farol.md", content: "O farol de Alcatraz pisca a cada 6 segundos e sua luz alcança 22 milhas náuticas em noite limpa." },
    ragQuestion: "de quantos em quantos segundos o farol pisca?",
    facts: [
      "O deploy do serviço de faturamento só acontece depois das 22h, fora do horário comercial",
      "A equipe de suporte prefere receber os incidentes pelo canal de plantão, nunca por e-mail",
    ],
  },
  mobile: {
    docs: [
      { title: "Guia da padaria Trigo Fino", source: "guias/padaria.md", content: "Na padaria Trigo Fino a massa do pão de fermentação natural descansa 18 horas na geladeira antes de ir ao forno a 240 graus." },
      { title: "Escala de entregas", source: "https://example.com/entregas.md", content: "As entregas de bicicleta saem às 7h e às 15h, cobrindo os bairros do centro, e o pedido mínimo é de duas baguetes." },
    ],
    question: "quanto tempo a massa do pão descansa?",
    rag: { title: "Ficha do viveiro de orquídeas", source: "fichas/viveiro.md", content: "No viveiro de orquídeas a umidade fica em 70% e as plantas são adubadas a cada quinze dias com NPK." },
    ragQuestion: "com que frequência as orquídeas são adubadas?",
    facts: [
      "O banco de dados de relatórios é somente leitura e é replicado a cada quinze minutos",
      "O idioma padrão das mensagens de commit do repositório é o português",
    ],
  },
} as const;

const visualDataOf = (projectName: string) => VISUAL_KNOWLEDGE[projectName as keyof typeof VISUAL_KNOWLEDGE] ?? VISUAL_KNOWLEDGE.desktop;

/** "há 3 segundos", "agora", "trecho 1234": mudam a cada execução. */
function volatileKnowledge(page: Page) {
  return [page.getByText(/^(há .+|agora|em .+)$/), page.getByText(/^trecho \d+$/)];
}

test("conhecimento com documentos e laboratório de busca", async ({ page, request, trackDocument }, testInfo) => {
  const data = visualDataOf(testInfo.project.name);
  const ids: number[] = [];
  for (const doc of data.docs) {
    const created = await ingestDocument(request, doc);
    trackDocument(created.id);
    ids.push(created.id);
  }
  await onlyDocumentsOf(page, () => ids);
  await onlyHitsOf(page, () => ids);
  await openPage(page, `/conhecimento?q=${encodeURIComponent(data.question)}&top_k=3`, "Conhecimento");
  await expect(page.getByRole("list", { name: "Documentos" }).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("list", { name: "Resultados da busca" }).getByRole("heading", { name: data.docs[0].title })).toBeVisible();
  await expect(page).toHaveScreenshot("conhecimento.png", { fullPage: true, mask: volatileKnowledge(page) });
});

test("memória de longo prazo do agente", async ({ page, request, trackMemory }, testInfo) => {
  const data = visualDataOf(testInfo.project.name);
  const ids: number[] = [];
  for (const content of data.facts) {
    const res = await postMemory(request, { agent_slug: "revisor", content });
    expect(res.status(), await res.text()).toBe(201);
    const memory = (await res.json()) as MemoryJson;
    trackMemory(memory.id);
    ids.push(memory.id);
  }
  await onlyMemoriesOf(page, () => ids);
  await openPage(page, "/agentes/revisor", "Revisor");
  const region = page.getByRole("region", { name: "Memória de longo prazo" });
  await expect(region.getByRole("list", { name: "Fatos lembrados" }).getByRole("listitem")).toHaveCount(2);
  await expect(region).toHaveScreenshot("memoria-agente.png", { mask: volatileKnowledge(page) });
});

/** A linha do tempo do run com RAG: só os trechos dos documentos deste teste (a base é global), com chunk_id fixo. */
async function onlyRunHitsOf(page: Page, titles: string[]) {
  await page.route(/\/api\/runs\/\d+$/, async (route) => {
    const response = await route.fetch();
    const run = (await response.json()) as { steps: Array<{ kind: string; payload: { hits?: Array<{ document: string; chunk_id?: number }>; output?: { hits?: Array<{ document: string; chunk_id?: number }> } } }> };
    // chunk_id é serial do banco (muda a cada execução) e aparece no JSON do tool_result: vira 0
    const keep = (hits?: Array<{ document: string; chunk_id?: number }>) =>
      hits?.filter((h) => titles.includes(h.document)).map((h) => ({ ...h, chunk_id: 0 }));
    for (const step of run.steps) {
      if (step.payload.hits) step.payload.hits = keep(step.payload.hits);
      if (step.payload.output?.hits) step.payload.output.hits = keep(step.payload.output.hits);
    }
    await route.fulfill({ response, json: run });
  });
}

test("run com RAG (#rag)", async ({ page, request, trackDocument }, testInfo) => {
  const data = visualDataOf(testInfo.project.name);
  // documento e pergunta só deste teste: o teste "conhecimento" ingere os outros títulos em paralelo
  const doc = await ingestDocument(request, data.rag);
  trackDocument(doc.id);
  const run = await waitForStatus(request, (await startRun(request, { agent_slug: "pesquisador", input: `#rag ${data.ragQuestion}` })).id);
  expect(run.output).toContain(data.rag.title);
  myRuns.push(run.id);
  await onlyRunHitsOf(page, [doc.title]);
  await openPage(page, `/runs/${run.id}`, `Run #${run.id}`);
  await expect(page.getByRole("list", { name: "Trechos encontrados" }).getByRole("listitem")).toHaveCount(1);
  await expect(page).toHaveScreenshot("run-rag.png", { fullPage: true, mask: [...volatileRun(page), ...volatileKnowledge(page)] });
});

test("run continuado (#continuar)", async ({ page, request }) => {
  const first = await runScenario(request, "calc");
  const next = await waitForStatus(request, (await startRun(request, { agent_slug: "operador", input: "#continuar e se fosse o dobro?", previous_run_id: first.id })).id);
  myRuns.push(first.id, next.id);
  await openPage(page, `/runs/${next.id}`, `Run #${next.id}`);
  await expect(page.getByRole("list", { name: "Trocas anteriores" })).toBeVisible();
  await expect(page).toHaveScreenshot("run-continuado.png", {
    fullPage: true,
    mask: [
      ...volatileRun(page),
      page.getByRole("link", { name: `Continua o run #${first.id}` }),
      page.getByRole("link", { name: `Run anterior da conversa #${first.id}` }),
      page.getByText(new RegExp(`#${first.id}\\b`)),
    ],
  });
});
