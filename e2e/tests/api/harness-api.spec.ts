import { expect, test } from "../../support/fixtures";
import { API_URL, JSON_HEADERS } from "../../support/api";
import { kinds, pendingApprovalOf, runScenario, startScenario, waitForStatus } from "../../support/runs";

/**
 * Peças do harness expostas pela API na fase 2: SSE (ADR 0006/0010), registro de tools,
 * catálogo de modelos (ADR 0008) e validações do POST /api/runs.
 */

interface SseEvent {
  event: string;
  data: any;
}

/** Parser mínimo de `text/event-stream`: blocos separados por linha em branco, campos `event:`/`data:`. */
function parseSse(body: string): SseEvent[] {
  return body
    .split(/\r?\n\r?\n/)
    .map((block) => block.trim())
    .filter((block) => block && !block.startsWith(":"))
    .map((block) => {
      const lines = block.split(/\r?\n/);
      const event = lines.find((l) => l.startsWith("event:"))?.slice(6).trim() ?? "message";
      const data = lines
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      return { event, data: JSON.parse(data) };
    });
}

test.describe("SSE GET /api/runs/{id}/events", () => {
  test("run terminado: replay de todos os steps em ordem de seq e fecha com done", async ({ request }) => {
    const run = await runScenario(request, "calc");
    const res = await request.get(`${API_URL}/api/runs/${run.id}/events`, { headers: { accept: "text/event-stream" } });
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/event-stream");

    const events = parseSse(await res.text());
    const steps = events.filter((e) => e.event === "step");
    expect(steps.map((e) => e.data.step.seq)).toEqual(run.steps.map((s) => s.seq));
    expect(steps.map((e) => e.data.step.kind)).toEqual(kinds(run));
    expect(steps.every((e) => e.data.type === "step" && e.data.step.run_id === run.id)).toBe(true);

    const last = events.at(-1)!;
    expect(last.event).toBe("done");
    expect(last.data).toMatchObject({ type: "done", run: { id: run.id, status: "succeeded", iterations: 2 } });
  });

  test("run pausado: replay + eventos ao vivo depois da aprovação, até o done", async ({ request, trackRun }) => {
    const queued = await startScenario(request, "ticket");
    trackRun(queued.id);
    const paused = await waitForStatus(request, queued.id, ["awaiting_approval"]);
    const approval = await pendingApprovalOf(request, queued.id);

    // A requisição SSE só resolve quando o servidor fecha o stream (após o `done`).
    const streamed = request.get(`${API_URL}/api/runs/${queued.id}/events`, { headers: { accept: "text/event-stream" }, timeout: 30_000 });
    const approve = await request.post(`${API_URL}/api/approvals/${approval.id}/approve`, { headers: JSON_HEADERS, data: {} });
    expect(approve.status()).toBe(200);

    const events = parseSse(await (await streamed).text());
    const seqs = events.filter((e) => e.event === "step").map((e) => e.data.step.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    expect(new Set(seqs).size).toBe(seqs.length); // sem duplicados
    // os 5 do replay + os novos (approval/approved, tool_result, llm_call, guardrail, output)
    expect(seqs.length).toBeGreaterThan(paused.steps.length);
    expect(seqs.at(-1)).toBe(10);
    expect(events.at(-1)).toMatchObject({ event: "done", data: { type: "done", run: { id: queued.id, status: "succeeded" } } });
  });

  test("run inexistente: 404", async ({ request }) => {
    const res = await request.get(`${API_URL}/api/runs/999999/events`, { headers: { accept: "text/event-stream" } });
    expect(res.status()).toBe(404);
  });
});

test.describe("catálogos", () => {
  test("GET /api/tools: 8 tools do registro, só create_ticket é sensível, todas com JSON Schema", async ({ request }) => {
    const res = await request.get(`${API_URL}/api/tools`, { headers: JSON_HEADERS });
    expect(res.status()).toBe(200);
    const tools = (await res.json()) as Array<{ name: string; description: string; is_sensitive: boolean; input_schema: Record<string, unknown> }>;
    expect(tools.map((t) => t.name).sort()).toEqual(
      ["calculator", "create_ticket", "delegate_to_agent", "fetch_url", "github_search_issues", "recall_memory", "remember_fact", "search_knowledge"].sort(),
    );
    expect(tools.filter((t) => t.is_sensitive).map((t) => t.name)).toEqual(["create_ticket"]);
    for (const tool of tools) {
      expect(tool.description.length, tool.name).toBeGreaterThan(10);
      expect(tool.input_schema, tool.name).toMatchObject({ type: "object" });
    }
  });

  test("GET /api/models: inclui typesafe/jev-router (Automático) e o modelo de cada semente, todos com tools", async ({ request }) => {
    const res = await request.get(`${API_URL}/api/models`, { headers: JSON_HEADERS });
    expect(res.status()).toBe(200);
    const models = (await res.json()) as Array<{ id: string; name: string; supports_tools: boolean; supported_efforts: string[] | null; context_length: number }>;
    const ids = models.map((m) => m.id);
    expect(ids).toContain("typesafe/jev-router");
    expect(ids).toEqual(expect.arrayContaining(["deepseek/deepseek-v4.1-flash", "google/gemini-3.5-flash-lite", "openai/gpt-6-luna", "anthropic/claude-haiku-5.5"]));
    expect(models.every((m) => m.supports_tools)).toBe(true);
    const jev = models.find((m) => m.id === "typesafe/jev-router")!;
    expect(jev.name).toContain("JEV");
    expect(jev.supported_efforts).toBeNull();
  });
});

test.describe("validações do POST /api/runs (422) e rotas de controle", () => {
  const cases: Array<[string, Record<string, unknown>, string[]]> = [
    ["corpo vazio", {}, ["agent_slug", "input"]],
    ["agente inexistente", { agent_slug: "agente-que-nao-existe", input: "oi" }, ["agent_slug"]],
    ["pedido vazio", { agent_slug: "operador", input: "" }, ["input"]],
    ["modo inválido", { agent_slug: "operador", input: "oi", mode: "turbo" }, ["mode"]],
  ];
  for (const [name, body, fields] of cases) {
    test(`422 com erro por campo: ${name}`, async ({ request }) => {
      const res = await request.post(`${API_URL}/api/runs`, { headers: JSON_HEADERS, data: body });
      expect(res.status()).toBe(422);
      const json = (await res.json()) as { message: string; errors: Record<string, string[]> };
      expect(json.message).toBeTruthy();
      expect(Object.keys(json.errors).sort()).toEqual(fields.sort());
    });
  }

  test("cancelar e aprovar recursos inexistentes: 404", async ({ request }) => {
    expect((await request.post(`${API_URL}/api/runs/999999/cancel`, { headers: JSON_HEADERS })).status()).toBe(404);
    expect((await request.post(`${API_URL}/api/approvals/999999/approve`, { headers: JSON_HEADERS, data: {} })).status()).toBe(404);
    expect((await request.post(`${API_URL}/api/approvals/999999/deny`, { headers: JSON_HEADERS, data: { reason: "x" } })).status()).toBe(404);
  });

  test("cancelar run já terminado: 409", async ({ request }) => {
    const run = await runScenario(request, "padrao");
    const res = await request.post(`${API_URL}/api/runs/${run.id}/cancel`, { headers: JSON_HEADERS });
    expect(res.status()).toBe(409);
  });

  test("POST /api/runs responde 202 na hora com o run queued (execução no worker)", async ({ request }) => {
    const res = await request.post(`${API_URL}/api/runs`, { headers: JSON_HEADERS, data: { agent_slug: "operador", input: "#calc quanto é (12*7)+3?" } });
    expect(res.status()).toBe(202);
    const run = await res.json();
    expect(run).toMatchObject({ status: "queued", trigger: "manual", parent_run_id: null, output: null, iterations: 0, mode: "loop" });
    await waitForStatus(request, run.id);
  });
});
