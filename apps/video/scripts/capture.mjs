#!/usr/bin/env node
/**
 * Captura dos clipes REAIS do painel para o vídeo tutorial.
 *
 * O QUE: abre o painel (:3000) num Chromium do Playwright, executa cada demonstração do vídeo como
 *        um usuário faria (cliques, digitação, rolagem) e grava um clipe por cena com `recordVideo`.
 *        Cada clipe vira `public/clips/<nome>.mp4` (H.264, 30 fps) e o `public/clips/manifest.json`
 *        guarda a duração e as MARCAS de tempo dos eventos (ex.: "clicou em Aprovar" aos 6,2 s).
 * POR QUÊ: o vídeo mostra o produto de verdade, não uma maquete. As marcas deixam as legendas do
 *        Remotion sincronizadas com o que acontece na tela mesmo se o app ficar mais rápido ou lento:
 *        regenerar os clipes realinha as legendas sozinho.
 * COMO:  a stack roda em Docker com LLM_PROVIDER=scripted (ADR 0011): nenhuma chamada ao OpenRouter,
 *        respostas determinísticas. As telas filtram dados de outros testes (agentes "QA Form",
 *        aprovações antigas, memórias e documentos de teste) a partir das respostas REAIS da API,
 *        como o E2E faz (`e2e/support/page.ts`). O que a captura cria na base (documento e fato) é
 *        apagado no fim.
 *
 * Uso (stack de pé):  bun run capture            (dentro de apps/video)
 *                     ONLY=calc,ticket bun run capture   (só alguns clipes)
 */
import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const OUT = path.resolve(HERE, "../public/clips");
const TMP = path.join(OUT, ".raw");
const API = process.env.API_URL ?? "http://localhost:8080";
const WEB = process.env.WEB_URL ?? "http://localhost:3000";
const VIEWPORT = { width: 1440, height: 810 }; // 16:9, mesma largura do E2E desktop
const { chromium } = createRequire(path.join(ROOT, "e2e/package.json"))("@playwright/test");

const RAG_QUESTION = "#rag qual é a senha de rádio da expedição polar Aurora?";
const RAG_DOC = {
  title: "Diário da expedição polar Aurora",
  source: "expedicoes/aurora.md",
  content: "A senha de rádio da expedição polar Aurora é Pinguim Dourado, e o contato diário com a base é às 19h.",
};
const FACT = "#lembrar A cafeteria do andar 7 do prédio Quimera abre às 6h40; a barista é a Ana (ana.lima@quimera.dev)";
const RECALL = "#recordar que horas abre a cafeteria do prédio Quimera?";

/** Ids criados durante a captura: as telas mostram só estes (mais as sementes). */
const mine = { runs: new Set(), docs: new Set(), memories: new Set() };

// ---------------------------------------------------------------- API (fetch direto, sem navegador)

async function api(method, url, body) {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { "content-type": "application/json", accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const json = await res.json();
  if (!res.ok) throw new Error(`${method} ${url} → HTTP ${res.status}: ${JSON.stringify(json)}`);
  return json;
}

async function waitRun(id, statuses, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const run = await api("GET", `/api/runs/${id}`);
    if (statuses.includes(run.status)) return run;
    if (Date.now() > deadline) throw new Error(`run ${id} parado em ${run.status}`);
    await sleep(200);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- filtros de tela (dados limpos)

/** Responde um GET com a resposta REAL filtrada por `keep` (mesma técnica do E2E). */
async function filterGet(page, pattern, keep) {
  await page.route(pattern, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    await route.fulfill({ response, json: Array.isArray(json) ? json.filter(keep) : json });
  });
}

const looksLikeTest = (text) => /\bQA\b|qa-|[a-z0-9]{10,}/i.test(text);

async function cleanScreens(page) {
  await filterGet(page, /\/api\/agents(\?.*)?$/, (a) => a.is_seed);
  await filterGet(page, /\/api\/approvals(\?.*)?$/, (a) => mine.runs.has(a.run_id));
  await filterGet(page, /\/api\/memories(\?.*)?$/, (m) => mine.memories.has(m.id));
  await filterGet(page, /\/api\/knowledge\/documents(\?.*)?$/, (d) => mine.docs.has(d.id) || !looksLikeTest(d.title));
  // Cada run aberto pelo painel entra na lista "meus" (aprovações dele aparecem no contador).
  page.on("response", (res) => {
    const match = /\/api\/runs\/(\d+)$/.exec(new URL(res.url()).pathname);
    if (match) mine.runs.add(Number(match[1]));
  });
}

// ---------------------------------------------------------------- cursor visível

/** O vídeo do Playwright não desenha o mouse: injeta um cursor (seta + anel no clique). */
const CURSOR_SCRIPT = `
  window.addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.id = "__cursor";
    c.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M4 2l15 9-6.5 1.6L9.6 19z" fill="#fff" stroke="#1b140c" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "-40px", top: "-40px", zIndex: 2147483647, pointerEvents: "none", transition: "transform 120ms" });
    document.body.appendChild(c);
    window.addEventListener("mousemove", (e) => { c.style.left = e.clientX - 4 + "px"; c.style.top = e.clientY - 2 + "px"; }, true);
    window.addEventListener("mousedown", () => { c.style.transform = "scale(0.82)"; }, true);
    window.addEventListener("mouseup", () => { c.style.transform = "scale(1)"; }, true);
  });
`;

// ---------------------------------------------------------------- ações "humanas"

/** Move o mouse até o centro do elemento em passos (movimento visível) e clica. */
async function clickOn(page, locator, { pause = 350 } = {}) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("elemento sem caixa para clicar");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  await sleep(pause);
  await page.mouse.down();
  await sleep(90);
  await page.mouse.up();
}

async function hover(page, locator, pause = 700) {
  const box = await locator.boundingBox();
  if (box) await page.mouse.move(box.x + Math.min(box.width / 2, 160), box.y + box.height / 2, { steps: 16 });
  await sleep(pause);
}

async function typeInto(page, locator, text, delay = 28) {
  await clickOn(page, locator, { pause: 200 });
  await locator.pressSequentially(text, { delay });
}

/** Rola suavemente até o elemento (`block`: onde ele fica na tela). */
async function scrollTo(locator, block = "center", pause = 900) {
  await locator.evaluate((el, b) => el.scrollIntoView({ behavior: "smooth", block: b }), block);
  await sleep(pause);
}

const heading1 = (page, name) => page.getByRole("heading", { level: 1, name });
const details = (page) => page.getByRole("region", { name: "Detalhes" });
const timeline = (page) => page.getByRole("list", { name: "Linha do tempo dos steps" });
const stepItem = (page, label) =>
  timeline(page).getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name: label }) });

async function openAgents(page) {
  await page.goto(`${WEB}/agentes`);
  await heading1(page, "Agentes").waitFor();
  await page.getByRole("status").filter({ hasText: "API on-line" }).waitFor();
  await sleep(600);
}

/** Diálogo "Executar agente": usa um atalho de demonstração OU escolhe agente e digita o pedido. */
async function launch(page, { trigger, agent, text }) {
  const dialog = page.getByRole("dialog", { name: "Executar agente" });
  await clickOn(page, page.getByRole("button", { name: "Executar agente" }));
  // Se a tela ainda estava assentando, o primeiro clique pode cair fora: tenta de novo.
  await dialog.waitFor({ timeout: 3000 }).catch(() => page.getByRole("button", { name: "Executar agente" }).click());
  await dialog.waitFor();
  await sleep(500);
  if (trigger) {
    await clickOn(page, dialog.getByRole("button", { name: new RegExp(`^Usar exemplo ${trigger} `) }));
  } else {
    await dialog.getByRole("combobox", { name: "Agente" }).selectOption(agent);
    await typeInto(page, dialog.getByRole("textbox", { name: "Pedido" }), text);
  }
  await sleep(700);
  await clickOn(page, dialog.getByRole("button", { name: "Executar", exact: true }));
  await page.waitForURL(/\/runs\/\d+$/);
  const id = Number(new URL(page.url()).pathname.split("/").pop());
  mine.runs.add(id);
  await heading1(page, `Run #${id}`).waitFor();
  return id;
}

const waitStatus = (page, label) => details(page).filter({ hasText: label }).waitFor({ timeout: 20_000 });

// ---------------------------------------------------------------- cenas

/** Cada cena recebe `page` e `mark(nome)` (grava o instante do evento no manifesto). */
const SCENES = {
  async agentes(page, mark) {
    await openAgents(page);
    mark("pronto");
    const cards = page.getByRole("article");
    const count = await cards.count();
    for (let i = 0; i < count; i++) await hover(page, cards.nth(i), 900);
    mark("fim");
  },

  async calc(page, mark) {
    await openAgents(page);
    mark("inicio");
    await launch(page, { trigger: "#calc" });
    mark("run");
    await waitStatus(page, "Concluído");
    await sleep(1200);
    await scrollTo(stepItem(page, "Chamada de tool"), "center", 1200);
    mark("loop");
    await clickOn(page, page.getByRole("button", { name: "Ver payload do step 4" }));
    await sleep(2200);
    await scrollTo(page.getByRole("region", { name: "Resposta" }), "center", 1600);
    mark("resposta");
    await sleep(1500);
    mark("fim");
  },

  async ticket(page, mark) {
    await openAgents(page);
    mark("inicio");
    const id = await launch(page, { trigger: "#ticket" });
    const card = page.getByRole("region", { name: "Aprovação pendente deste run" });
    await card.waitFor();
    await waitRun(id, ["awaiting_approval"]);
    mark("pausa");
    await scrollTo(card, "center", 1200);
    await hover(page, card.getByRole("heading", { name: /quer rodar/ }), 2200);
    mark("aprovar");
    await clickOn(page, card.getByRole("button", { name: "Aprovar" }), { pause: 600 });
    await waitStatus(page, "Concluído");
    mark("concluido");
    await sleep(1000);
    await scrollTo(stepItem(page, "Aprovação humana").last(), "center", 1400);
    await sleep(1600);
    await scrollTo(page.getByRole("region", { name: "Resposta" }), "center", 1500);
    mark("fim");
  },

  async delegar(page, mark) {
    await openAgents(page);
    mark("inicio");
    const id = await launch(page, { trigger: "#delegar" });
    await waitStatus(page, "Concluído");
    const maestro = await waitRun(id, ["succeeded"]);
    const reviewer = maestro.children.find((c) => c.trigger === "chain");
    const child = maestro.children.find((c) => c.trigger === "handoff");
    await waitRun(reviewer.id, ["succeeded"]);
    const children = page.getByRole("region", { name: "Árvore do pedido" }).getByRole("list", { name: "Runs filhos" }).getByRole("listitem");
    await children.nth(1).waitFor({ timeout: 5000 }).catch(() => page.reload());
    await children.nth(1).waitFor();
    mark("arvore");
    await hover(page, children.nth(0), 1300);
    await hover(page, children.nth(1), 1300);
    await scrollTo(page.getByRole("meter", { name: "Confiança do roteador" }), "center", 1200);
    mark("roteador");
    await sleep(2400);
    await scrollTo(page.getByRole("region", { name: "Árvore do pedido" }), "center", 900);
    await clickOn(page, page.getByRole("link", { name: `Abrir run filho #${child.id}` }).first());
    await heading1(page, `Run #${child.id}`).waitFor();
    mark("filho");
    await sleep(1500);
    await scrollTo(stepItem(page, "Chamada de tool"), "center", 2200);
    mark("fim");
  },

  async injecao(page, mark) {
    await openAgents(page);
    mark("inicio");
    await launch(page, { trigger: "injeção" });
    await waitStatus(page, "Bloqueado");
    mark("bloqueado");
    await sleep(1200);
    await scrollTo(stepItem(page, "Guardrail"), "center", 1200);
    await hover(page, stepItem(page, "Guardrail"), 2200);
    mark("fim");
  },

  async limite(page, mark) {
    await openAgents(page);
    mark("inicio");
    await launch(page, { trigger: "#loop-infinito" });
    await waitStatus(page, "Limite atingido");
    mark("limite");
    await hover(page, page.getByRole("meter", { name: /Iterações usadas/ }), 2200);
    await scrollTo(timeline(page), "end", 2400);
    mark("fim");
  },

  async rag(page, mark) {
    await openAgents(page);
    mark("inicio");
    await launch(page, { agent: "pesquisador", text: RAG_QUESTION });
    await waitStatus(page, "Concluído");
    await scrollTo(page.getByRole("region", { name: "Resposta" }), "center", 600);
    mark("semdoc");
    await sleep(2600);
    await clickOn(page, page.getByRole("link", { name: "Conhecimento" }).filter({ visible: true }).first());
    await heading1(page, "Conhecimento").waitFor();
    mark("conhecimento");
    const form = page.getByRole("form", { name: "Adicionar documento" });
    await typeInto(page, form.getByRole("textbox", { name: "Título" }), RAG_DOC.title, 18);
    await typeInto(page, form.getByRole("textbox", { name: "Fonte (opcional)" }), RAG_DOC.source, 18);
    await typeInto(page, form.getByRole("textbox", { name: "Conteúdo (texto ou markdown)" }), RAG_DOC.content, 10);
    const created = page.waitForResponse((r) => r.url().endsWith("/api/knowledge/documents") && r.request().method() === "POST");
    await clickOn(page, form.getByRole("button", { name: "Adicionar à base" }));
    mine.docs.add((await (await created).json()).id);
    await form.getByRole("status").filter({ hasText: "entrou na base" }).waitFor();
    mark("ingerido");
    await sleep(2200);
    await clickOn(page, page.getByRole("link", { name: "Agentes" }).filter({ visible: true }).first());
    await heading1(page, "Agentes").waitFor();
    await page.getByRole("article").first().waitFor();
    await sleep(800);
    await launch(page, { agent: "pesquisador", text: RAG_QUESTION });
    await waitStatus(page, "Concluído");
    await scrollTo(page.getByRole("region", { name: "Resposta" }), "center", 600);
    mark("comdoc");
    await sleep(2600);
    await scrollTo(stepItem(page, "Busca (RAG)"), "center", 2600);
    mark("fim");
  },

  async memoria(page, mark) {
    await openAgents(page);
    mark("inicio");
    const learnId = await launch(page, { agent: "pesquisador", text: FACT });
    await waitStatus(page, "Concluído");
    const learned = await waitRun(learnId, ["succeeded"]);
    const memoryId = learned.steps.find((s) => s.kind === "tool_result")?.payload.output.memory_id;
    if (memoryId) mine.memories.add(memoryId);
    await scrollTo(page.getByRole("list", { name: "Fatos guardados" }), "center", 600);
    mark("lembrou");
    await sleep(2400);
    await page.goto(`${WEB}/agentes/pesquisador`);
    await heading1(page, "Pesquisador").waitFor();
    await scrollTo(page.getByRole("region", { name: "Memória de longo prazo" }), "center", 600);
    mark("agente");
    await sleep(2400);
    await openAgents(page);
    await launch(page, { agent: "pesquisador", text: RECALL });
    await waitStatus(page, "Concluído");
    await scrollTo(page.getByRole("region", { name: "Resposta" }), "center", 600);
    mark("recordou");
    await sleep(2600);
    mark("fim");
  },

  async continuar(page, mark) {
    const first = await waitRun((await api("POST", "/api/runs", { agent_slug: "operador", input: "#calc quanto é (12*7)+3?" })).id, ["succeeded"]);
    mine.runs.add(first.id);
    await page.goto(`${WEB}/runs/${first.id}`);
    await heading1(page, `Run #${first.id}`).waitFor();
    await sleep(800);
    mark("inicio");
    const composer = page.getByRole("region", { name: "Continuar conversa" });
    await scrollTo(composer, "center", 900);
    const box = composer.getByRole("textbox", { name: "Próxima mensagem para Operador" });
    await typeInto(page, box, "#continuar e se fosse o dobro?", 45);
    await sleep(500);
    await clickOn(page, composer.getByRole("button", { name: "Continuar conversa" }));
    await page.waitForURL((url) => !url.pathname.endsWith(`/runs/${first.id}`));
    await waitStatus(page, "Concluído");
    mark("continuacao");
    await scrollTo(page.getByRole("region", { name: "Conversa anterior" }), "center", 2200);
    await scrollTo(page.getByRole("list", { name: "Trocas anteriores" }), "center", 2600);
    mark("fim");
  },
};

// ---------------------------------------------------------------- gravação

/** Grava uma cena num contexto novo (um arquivo de vídeo por cena) e devolve as marcas. */
async function record(browser, name) {
  const dir = path.join(TMP, name);
  const context = await browser.newContext({
    viewport: VIEWPORT,
    colorScheme: "dark",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    recordVideo: { dir, size: VIEWPORT },
  });
  await context.addInitScript(CURSOR_SCRIPT);
  const page = await context.newPage();
  const t0 = Date.now();
  const marks = {};
  await cleanScreens(page);
  await SCENES[name](page, (key) => (marks[key] = (Date.now() - t0) / 1000));
  const video = page.video();
  await context.close();
  return { raw: await video.path(), marks };
}

/** webm (VP9, fps variável) → mp4 H.264 30 fps: formato que o Remotion decodifica rápido. */
function toMp4(raw, file) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-r", "30", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-an", file]);
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  return Number(String(out).trim());
}

async function cleanup() {
  for (const id of mine.docs) await api("DELETE", `/api/knowledge/documents/${id}`).catch(() => {});
  for (const id of mine.memories) await api("DELETE", `/api/memories/${id}`).catch(() => {});
}

async function loadManifest(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return { clips: {} };
  }
}

async function main() {
  await api("GET", "/api/health").catch(() => {
    throw new Error(`API fora do ar em ${API}: suba a stack (docker compose up -d)`);
  });
  const only = process.env.ONLY?.split(",").filter(Boolean);
  const names = Object.keys(SCENES).filter((n) => !only || only.includes(n));
  await mkdir(OUT, { recursive: true });
  const manifestFile = path.join(OUT, "manifest.json");
  const manifest = await loadManifest(manifestFile);
  const browser = await chromium.launch();
  try {
    for (const name of names) {
      const { raw, marks } = await record(browser, name);
      const duration = toMp4(raw, path.join(OUT, `${name}.mp4`));
      manifest.clips[name] = { file: `clips/${name}.mp4`, duration, marks };
      manifest.generated_at = new Date().toISOString();
      await writeFile(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
      console.log(`✓ ${name}: ${duration.toFixed(1)} s · marcas ${JSON.stringify(marks)}`);
    }
  } finally {
    await browser.close();
    await cleanup();
    await rm(TMP, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
