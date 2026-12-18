import { expectNoSeriousViolations } from "../../support/axe";
import { expect, test } from "../../support/fixtures";
import { type DocumentJson, type MemoryJson, ingestDocument, onlyDocumentsOf, onlyMemoriesOf, postMemory, qaCode } from "../../support/knowledge";
import { onlySeedAgents, openPage } from "../../support/page";
import { firstStep, startRun, waitForStatus } from "../../support/runs";

/**
 * axe nas telas novas da fase 3 (WCAG 2.x A/AA + best-practice, falha em `serious`/`critical`), nos
 * dois temas: Conhecimento (lista + laboratório com resultados, diálogo de exclusão, estado vazio),
 * memória do agente (com a confirmação de esquecer aberta) e runs com os steps novos (retrieval,
 * memory recall/remember, soft_window + "Conversa anterior" + "Continuar conversa").
 */
const CONTENT = "A estação meteorológica Boreal mede o vento a cada 10 minutos e envia o boletim às 7h para a equipe de campo.";
const QUESTION = "de quanto em quanto tempo a estação mede o vento?";
const MEMORY_SUBJECTS: Record<string, { fact: string; question: string }> = {
  "dark-desktop": { fact: "O laboratório de óptica calibra os lasers às quintas-feiras", question: "quando o laboratório de óptica calibra os lasers?" },
  "light-desktop": { fact: "A frota de vans elétricas é recarregada no subsolo durante a noite", question: "onde as vans elétricas são recarregadas?" },
  "dark-mobile": { fact: "O coral da empresa ensaia na sala 12 toda terça depois do almoço", question: "onde o coral da empresa ensaia?" },
  "light-mobile": { fact: "A horta do terraço é regada por um sistema de gotejamento às 5h", question: "como a horta do terraço é regada?" },
};

for (const theme of ["dark", "light"] as const) {
  test.describe(`tema ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("colmeia-theme", t), theme);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await onlySeedAgents(page);
    });

    test("Conhecimento com documentos e resultados do laboratório sem violações sérias", async ({ page, request, trackDocument }, testInfo) => {
      const doc = await ingestDocument(request, { title: `Estação Boreal ${qaCode()}`, source: "https://example.com/boreal.md", content: CONTENT });
      trackDocument(doc.id);
      await onlyDocumentsOf(page, () => [doc.id]);
      await openPage(page, `/conhecimento?q=${encodeURIComponent(QUESTION)}`, "Conhecimento");
      await expect(page.getByRole("list", { name: "Resultados da busca" }).getByRole("heading", { name: doc.title })).toBeVisible();
      await expect(page.getByRole("link", { name: /boreal\.md.*\(abre em nova aba\)/ })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "conhecimento");
    });

    test("Conhecimento com o diálogo de exclusão aberto sem violações sérias", async ({ page, request, trackDocument }, testInfo) => {
      const doc: DocumentJson = await ingestDocument(request, { title: `Estação Boreal ${qaCode()}`, content: CONTENT });
      trackDocument(doc.id);
      await onlyDocumentsOf(page, () => [doc.id]);
      await openPage(page, "/conhecimento", "Conhecimento");
      await page.getByRole("button", { name: `Excluir ${doc.title}` }).click();
      await expect(page.getByRole("dialog", { name: `Excluir “${doc.title}”?` })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "diálogo de exclusão");
    });

    test("Conhecimento vazio com erros de validação no formulário sem violações sérias", async ({ page }, testInfo) => {
      await onlyDocumentsOf(page, () => []);
      await openPage(page, "/conhecimento", "Conhecimento");
      await expect(page.getByRole("heading", { name: "A base ainda está vazia" })).toBeVisible();
      await page.getByRole("button", { name: "Adicionar à base" }).click();
      await expect(page.getByRole("textbox", { name: "Título" })).toHaveAttribute("aria-invalid", "true");
      await expectNoSeriousViolations(page, testInfo, "conhecimento vazio");
    });

    test("memória do agente com confirmação de esquecer aberta sem violações sérias", async ({ page, request, trackMemory }, testInfo) => {
      const res = await postMemory(request, { agent_slug: "revisor", content: `O relatório trimestral ${qaCode()} (${theme}, ${testInfo.project.name}) é revisado pela diretoria financeira` });
      expect(res.status(), await res.text()).toBe(201);
      const memory = (await res.json()) as MemoryJson;
      trackMemory(memory.id);
      await onlyMemoriesOf(page, () => [memory.id]);
      await openPage(page, "/agentes/revisor", "Revisor");
      await page.getByRole("button", { name: /^Esquecer: O relatório trimestral/ }).click();
      await expect(page.getByRole("group", { name: /^Confirmar: esquecer “/ })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "memória do agente");
    });

    test("run #rag (step Busca com trechos e medidor) sem violações sérias", async ({ page, request, trackDocument }, testInfo) => {
      const doc = await ingestDocument(request, { title: `Estação Boreal ${qaCode()}`, content: CONTENT });
      trackDocument(doc.id);
      const run = await waitForStatus(request, (await startRun(request, { agent_slug: "pesquisador", input: `#rag ${QUESTION}` })).id);
      await openPage(page, `/runs/${run.id}`, `Run #${run.id}`);
      await expect(page.getByRole("list", { name: "Trechos encontrados" })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "run #rag");
    });

    test("run com memória (remember e recall) sem violações sérias", async ({ page, request, trackMemory }, testInfo) => {
      // 4 instâncias em paralelo (2 temas × 2 projetos) no mesmo agente: assuntos diferentes, senão a
      // deduplicação (>= 0.92) junta os fatos e a limpeza de uma instância apaga o fato da outra
      const subject = MEMORY_SUBJECTS[`${theme}-${testInfo.project.name}`] ?? MEMORY_SUBJECTS["dark-desktop"]!;
      const fact = `${subject.fact} (código ${qaCode()})`;
      const learned = await waitForStatus(request, (await startRun(request, { agent_slug: "pesquisador", input: `#lembrar ${fact}` })).id);
      trackMemory(firstStep(learned, "tool_result").payload.output.memory_id);
      await openPage(page, `/runs/${learned.id}`, `Run #${learned.id}`);
      await expect(page.getByRole("list", { name: "Fatos guardados" })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "run #lembrar");

      const recalled = await waitForStatus(request, (await startRun(request, { agent_slug: "pesquisador", input: `#recordar ${subject.question}` })).id);
      await openPage(page, `/runs/${recalled.id}`, `Run #${recalled.id}`);
      await expect(page.getByRole("list", { name: "Fatos lembrados" })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "run #recordar");
    });

    test("run continuado (Conversa anterior, janela soft e Continuar conversa) sem violações sérias", async ({ page, request }, testInfo) => {
      const first = await waitForStatus(request, (await startRun(request, { agent_slug: "operador", input: "#calc quanto é (12*7)+3?" })).id);
      const next = await waitForStatus(request, (await startRun(request, { agent_slug: "operador", input: "#continuar e o dobro?", previous_run_id: first.id })).id);
      await openPage(page, `/runs/${next.id}`, `Run #${next.id}`);
      await expect(page.getByRole("region", { name: "Conversa anterior" })).toBeVisible();
      await expect(page.getByRole("list", { name: "Trocas anteriores" })).toBeVisible();
      await expect(page.getByRole("region", { name: "Continuar conversa" })).toBeVisible();
      await expectNoSeriousViolations(page, testInfo, "run continuado");
    });
  });
}
