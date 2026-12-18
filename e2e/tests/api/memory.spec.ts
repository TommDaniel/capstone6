import { expect, test } from "../../support/fixtures";
import { API_URL, JSON_HEADERS } from "../../support/api";
import { ingestDocument, listMemories, postMemory, qaCode } from "../../support/knowledge";
import {
  firstStep,
  kinds,
  payloadsOf,
  pendingApprovalOf,
  startRun,
  waitForStatus,
  type RunWithStepsJson,
} from "../../support/runs";

/**
 * Fase 3 ponta a ponta pela API (ScriptedProvider, ADR 0011): o efeito de RAG, memória hard, memória
 * soft e mascaramento de PII precisa ser OBSERVÁVEL no ledger e na resposta, não só "a tool rodou".
 * Os roteiros leem do contexto que o harness montou (trecho, fatos, conversa anterior): se o
 * `ContextBuilder` quebrar, a resposta muda e o teste quebra.
 */

async function run(request: Parameters<typeof startRun>[0], body: Parameters<typeof startRun>[1]): Promise<RunWithStepsJson> {
  const queued = await startRun(request, body);
  return waitForStatus(request, queued.id);
}

const memorySteps = (r: RunWithStepsJson, operation: string) => payloadsOf(r, "memory").filter((p) => p.operation === operation);

test.describe("critério: RAG com efeito observável (A/B)", () => {
  test("#rag sem o documento não cita nada; com o documento cita fonte e trecho; step retrieval no ledger", async ({ request, trackDocument }) => {
    const code = qaCode();
    const question = `qual é a senha de rádio da expedição polar Aurora-${code}?`;
    const input = `#rag ${question}`;

    // A: base sem o documento
    const before = await run(request, { agent_slug: "pesquisador", input });
    expect(before.status).toBe("succeeded");
    expect(before.output).toBe(`Não encontrei nada sobre "${question}" na base de conhecimento interna, então não posso afirmar nada. Ingerir um documento sobre o assunto resolve.`);
    expect(firstStep(before, "retrieval").payload.hits.some((h: { document: string }) => h.document.includes(code))).toBe(false);

    // B: ingere o documento e roda o MESMO pedido
    const title = `Diário da expedição Aurora-${code}`;
    const source = `expedicoes/aurora-${code}.md`;
    const excerpt = `A senha de rádio da expedição polar Aurora-${code} é Pinguim Dourado, e o contato diário é às 19h.`;
    const doc = await ingestDocument(request, { title, source, content: excerpt });
    trackDocument(doc.id);

    const after = await run(request, { agent_slug: "pesquisador", input });
    expect(after.status).toBe("succeeded");
    expect(after.output).toBe(`Segundo o documento "${title}" (fonte: ${source}): ${excerpt}`);
    expect(after.output).not.toBe(before.output);

    const retrieval = firstStep(after, "retrieval").payload;
    expect(retrieval.query).toBe(question);
    expect(retrieval.hits[0]).toMatchObject({ document: title, excerpt, chunk_id: expect.any(Number) });
    expect(retrieval.hits[0].score).toBeGreaterThanOrEqual(0.3);
    // a busca é uma tool: retrieval fica entre tool_call e tool_result
    const k = kinds(after);
    expect(k.slice(k.indexOf("tool_call"), k.indexOf("tool_call") + 3)).toEqual(["tool_call", "retrieval", "tool_result"]);
    expect(firstStep(after, "tool_call").payload).toMatchObject({ tool: "search_knowledge", arguments: { query: question } });
  });
});

test.describe("critério: memória hard (longo prazo) entre runs", () => {
  test("#lembrar grava o fato mascarado; GET /api/memories lista; o run seguinte recebe o fato (recall) e #memoria o consulta", async ({ request, trackMemory }) => {
    const code = qaCode();
    const email = `ana.lima.${code.toLowerCase()}@quimera.dev`;
    const remembered = await run(request, {
      agent_slug: "pesquisador",
      input: `#lembrar A cafeteria do andar 7 do prédio Quimera-${code} abre às 6h40; a barista se chama Ana (${email})`,
    });
    expect(remembered.status).toBe("succeeded");
    const result = firstStep(remembered, "tool_result").payload;
    expect(result).toMatchObject({ tool: "remember_fact", ok: true, output: { saved: true } });
    trackMemory(result.output.memory_id);

    const masked = `A cafeteria do andar 7 do prédio Quimera-${code} abre às 6h40; a barista se chama Ana ([e-mail oculto])`;
    expect(memorySteps(remembered, "remember")).toEqual([expect.objectContaining({ items: [masked] })]);
    expect(remembered.output).toContain(masked);
    // o e-mail não aparece em lugar nenhum do run gravado (args, resultado, saída)
    expect(JSON.stringify(remembered)).not.toContain(email);

    const memories = await listMemories(request, "pesquisador");
    expect(memories.find((m) => m.id === result.output.memory_id)).toMatchObject({
      agent_slug: "pesquisador",
      content: masked,
      source_run_id: remembered.id,
    });

    // run seguinte, sem tool: o harness recupera o fato e o põe no system prompt (step memory/recall)
    const recalled = await run(request, { agent_slug: "pesquisador", input: `#recordar que horas abre a cafeteria do prédio Quimera-${code}?` });
    expect(recalled.status).toBe("succeeded");
    const recall = memorySteps(recalled, "recall");
    expect(recall).toHaveLength(1);
    expect(recall[0].items).toContain(masked);
    expect(kinds(recalled).slice(0, 3)).toEqual(["input", "guardrail", "memory"]);
    expect(recalled.output).toContain(masked);
    expect(recalled.output).toMatch(/^Pelo que aprendi em runs anteriores: /);

    // tool recall_memory sob demanda
    const searched = await run(request, { agent_slug: "pesquisador", input: `#memoria horário da cafeteria Quimera-${code}` });
    expect(searched.status).toBe("succeeded");
    expect(firstStep(searched, "tool_call").payload).toMatchObject({ tool: "recall_memory" });
    expect(searched.output).toBe(`Encontrei na memória: ${masked}`);
  });

  test("#recordar sem fato relevante: resposta honesta e nenhum step memory vazio", async ({ request }) => {
    const question = `qual é o nome do gato do faroleiro da ilha Zarabatana-${qaCode()}?`;
    const r = await run(request, { agent_slug: "revisor", input: `#recordar ${question}` });
    expect(r.status).toBe("succeeded");
    expect(r.output).toBe(`Não tenho nenhum fato guardado na memória que ajude com "${question}".`);
    expect(kinds(r)).not.toContain("memory");
  });

  test("#lembrar o mesmo fato duas vezes não duplica (saved: false, duplicate_of aponta o original)", async ({ request, trackMemory }) => {
    const fact = `O elevador de carga do galpão Hélio-${qaCode()} suporta no máximo 800 quilos`;
    const first = await run(request, { agent_slug: "pesquisador", input: `#lembrar ${fact}` });
    const original = firstStep(first, "tool_result").payload.output.memory_id;
    trackMemory(original);

    const second = await run(request, { agent_slug: "pesquisador", input: `#lembrar ${fact}` });
    expect(second.status).toBe("succeeded");
    expect(firstStep(second, "tool_result").payload).toMatchObject({
      tool: "remember_fact",
      ok: true,
      output: { saved: false, duplicate_of: original, fact },
    });
    expect(memorySteps(second, "remember")[0].summary).toContain("nada duplicado");
    expect((await listMemories(request, "pesquisador")).filter((m) => m.content === fact)).toHaveLength(1);
  });

  test("cadastro manual: 201 mascarando PII, 422 de validação e de duplicata, DELETE 204/404", async ({ request, trackMemory }) => {
    const code = qaCode();
    const res = await postMemory(request, {
      agent_slug: "revisor",
      content: `O gerente do projeto Vespa-${code} é o Carlos, CPF 123.456.789-09, e-mail carlos.${code.toLowerCase()}@vespa.dev`,
    });
    expect(res.status(), await res.text()).toBe(201);
    const memory = await res.json();
    trackMemory(memory.id);
    expect(memory).toMatchObject({ agent_slug: "revisor", source_run_id: null });
    expect(memory.content).toContain("[e-mail oculto]");
    expect(memory.content).not.toContain("123.456.789-09");
    expect(memory.content).not.toContain("@vespa.dev");

    const dup = await postMemory(request, { agent_slug: "revisor", content: memory.content });
    expect(dup.status()).toBe(422);
    expect((await dup.json()).errors).toHaveProperty("content");

    const invalid = await postMemory(request, { agent_slug: "agente-que-nao-existe", content: "abc" });
    expect(invalid.status()).toBe(422);
    expect(Object.keys((await invalid.json()).errors).sort()).toEqual(["agent_slug", "content"]);

    const del = await request.delete(`${API_URL}/api/memories/${memory.id}`, { headers: JSON_HEADERS });
    expect(del.status()).toBe(204);
    expect((await listMemories(request, "revisor")).some((m) => m.id === memory.id)).toBe(false);
    const again = await request.delete(`${API_URL}/api/memories/${memory.id}`, { headers: JSON_HEADERS });
    expect(again.status()).toBe(404);
  });
});

test.describe("critério: memória soft entre runs (conversa continuada)", () => {
  test("#continuar com previous_run_id retoma a troca anterior (step soft_window) e a cadeia acumula", async ({ request }) => {
    const first = await run(request, { agent_slug: "operador", input: "#calc quanto é (12*7)+3?" });
    expect(first.status).toBe("succeeded");

    const second = await run(request, { agent_slug: "operador", input: "#continuar e se fosse o dobro?", previous_run_id: first.id });
    expect(second.status).toBe("succeeded");
    expect(second.previous_run_id).toBe(first.id);
    expect(second.output).toBe(`Continuando a nossa conversa: antes você disse "${first.input}" e eu respondi "${first.output}".`);
    const [soft] = memorySteps(second, "soft_window");
    expect(soft.items).toEqual([`Usuário: ${first.input}`, `Agente: ${first.output}`]);
    expect(kinds(second).slice(0, 3)).toEqual(["input", "guardrail", "memory"]);

    // terceira volta: a janela tem as duas trocas anteriores, a mais antiga primeiro
    const third = await run(request, { agent_slug: "operador", input: "#continuar resuma", previous_run_id: second.id });
    expect(third.output).toContain(`antes você disse "${second.input}"`);
    const [window] = memorySteps(third, "soft_window");
    expect(window.items.at(0)).toBe(`Usuário: ${first.input}`);
    expect(window.items.at(-1)).toBe(`Agente: ${second.output}`);
  });

  test("#continuar sem previous_run_id não inventa conversa e não grava soft_window", async ({ request }) => {
    const r = await run(request, { agent_slug: "operador", input: "#continuar de onde paramos?" });
    expect(r.previous_run_id).toBeNull();
    expect(r.output).toBe("Não há conversa anterior neste run. Envie o pedido com previous_run_id para continuar uma conversa.");
    expect(memorySteps(r, "soft_window")).toEqual([]);
  });

  test("previous_run_id inválido → 422: inexistente, de outro agente e run ainda não terminado", async ({ request, trackRun }) => {
    const post = (data: Record<string, unknown>) => request.post(`${API_URL}/api/runs`, { headers: JSON_HEADERS, data });

    const missing = await post({ agent_slug: "operador", input: "#continuar", previous_run_id: 999_999_999 });
    expect(missing.status()).toBe(422);
    expect((await missing.json()).errors).toHaveProperty("previous_run_id");

    const other = await run(request, { agent_slug: "revisor", input: "Olá" });
    const crossAgent = await post({ agent_slug: "operador", input: "#continuar", previous_run_id: other.id });
    expect(crossAgent.status()).toBe(422);
    expect((await crossAgent.json()).errors.previous_run_id[0]).toContain("outro agente");

    const paused = await startRun(request, { agent_slug: "operador", input: "#ticket abrir chamado: fila lenta" });
    trackRun(paused.id);
    await waitForStatus(request, paused.id, ["awaiting_approval"]);
    const unfinished = await post({ agent_slug: "operador", input: "#continuar", previous_run_id: paused.id });
    expect(unfinished.status()).toBe(422);
    expect((await unfinished.json()).errors).toHaveProperty("previous_run_id");
  });
});

test.describe("critério: dados sensíveis nos argumentos de tool (governança)", () => {
  test("#chamado-com-contato: ledger e aprovação mostram [e-mail oculto]/[telefone oculto]; aprovado, o run conclui sem vazar", async ({ request, trackRun }) => {
    const email = "maria.souza@empresa.com.br";
    const phone = "98765-4321";
    const queued = await startRun(request, { agent_slug: "operador", input: "#chamado-com-contato abrir chamado do deploy" });
    trackRun(queued.id);
    const paused = await waitForStatus(request, queued.id, ["awaiting_approval"]);

    const call = firstStep(paused, "tool_call").payload;
    expect(call).toMatchObject({ tool: "create_ticket", is_sensitive: true });
    expect(call.arguments.body).toBe("Falar com [e-mail oculto] ou [telefone oculto] antes de reiniciar o pipeline.");

    const approval = await pendingApprovalOf(request, queued.id);
    expect(approval.arguments).toMatchObject({ body: "Falar com [e-mail oculto] ou [telefone oculto] antes de reiniciar o pipeline." });
    expect(JSON.stringify(approval)).not.toContain(email);

    const decided = await request.post(`${API_URL}/api/approvals/${approval.id}/approve`, { headers: JSON_HEADERS, data: {} });
    expect(decided.status(), await decided.text()).toBe(200);
    const done = await waitForStatus(request, queued.id, ["succeeded", "failed"]);
    expect(done.status).toBe("succeeded");
    expect(firstStep(done, "tool_result").payload).toMatchObject({ tool: "create_ticket", ok: true });
    expect(done.output).toBe("Pronto: o ticket foi aberto com o contato do responsável.");
    const ledger = JSON.stringify(done);
    expect(ledger).not.toContain(email);
    expect(ledger).not.toContain(phone);
  });
});
