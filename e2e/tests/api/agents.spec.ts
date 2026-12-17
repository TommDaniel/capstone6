import { test, expect } from "../../support/fixtures";
import { JSON_HEADERS, SEEDS, validAgentInput, type AgentJson } from "../../support/api";

/**
 * CRUD de agentes pela API (fase 1). Prova o critério "criar agentes" do enunciado e as regras
 * de proteção das sementes (docs/API.md). Todo agente criado aqui é apagado pela fixture.
 */
test.describe("GET /api/agents", () => {
  test("lista as 4 sementes primeiro, cada uma com seu modelo barato", async ({ request }) => {
    const res = await request.get("/api/agents");
    expect(res.status()).toBe(200);
    const agents = (await res.json()) as AgentJson[];

    const firstFour = agents.slice(0, 4).map((a) => ({ slug: a.slug, model: a.model, role: a.role, is_seed: a.is_seed }));
    expect(firstFour).toEqual(SEEDS.map((s) => ({ slug: s.slug, model: s.model, role: s.role, is_seed: true })));
  });

  test("modelos são diferentes por agente (um modelo por especialista)", async ({ request }) => {
    const agents = (await (await request.get("/api/agents")).json()) as AgentJson[];
    const models = agents.filter((a) => a.is_seed).map((a) => a.model);
    expect(new Set(models).size).toBe(models.length);
  });

  test("Maestro orquestra em loop e dispara o Revisor em cadeia", async ({ request }) => {
    const maestro = (await (await request.get("/api/agents/maestro")).json()) as AgentJson;
    expect(maestro).toMatchObject({ mode: "loop", chain_to: "revisor", is_delegable: false });
    expect(maestro.tools).toEqual(["delegate_to_agent", "recall_memory"]);
  });

  test("agente inexistente responde 404", async ({ request }) => {
    const res = await request.get("/api/agents/nao-existe-mesmo");
    expect(res.status()).toBe(404);
  });
});

test.describe("CRUD de agente dinâmico", () => {
  test("POST cria (201) com slug gerado do nome e ele aparece na listagem", async ({ request, trackAgent }) => {
    const input = validAgentInput({ name: `QA Criar ${Date.now()}` });
    const res = await request.post("/api/agents", { headers: JSON_HEADERS, data: input });
    expect(res.status()).toBe(201);
    const created = (await res.json()) as AgentJson;
    trackAgent(created.slug);

    expect(created).toMatchObject({ name: input.name, model: input.model, is_seed: false });
    expect(created.slug).toMatch(/^qa-criar-\d+$/);

    const list = (await (await request.get("/api/agents")).json()) as AgentJson[];
    expect(list.map((a) => a.slug)).toContain(created.slug);
  });

  test("PUT é parcial: muda modelo e limite, mantém o resto e o slug", async ({ request, createAgent }) => {
    const agent = await createAgent();
    const res = await request.put(`/api/agents/${agent.slug}`, {
      headers: JSON_HEADERS,
      data: { model: "qwen/qwen-turbo", max_iterations: 5, effort: "medium" },
    });
    expect(res.status()).toBe(200);
    const updated = (await res.json()) as AgentJson;
    expect(updated).toMatchObject({ slug: agent.slug, name: agent.name, model: "qwen/qwen-turbo", max_iterations: 5, effort: "medium" });
    expect(updated.instructions).toBe(agent.instructions);

    const reread = (await (await request.get(`/api/agents/${agent.slug}`)).json()) as AgentJson;
    expect(reread.model).toBe("qwen/qwen-turbo");
  });

  test("DELETE remove (204) e depois o agente responde 404", async ({ request, createAgent }) => {
    const agent = await createAgent();
    expect((await request.delete(`/api/agents/${agent.slug}`)).status()).toBe(204);
    expect((await request.get(`/api/agents/${agent.slug}`)).status()).toBe(404);
  });
});

test.describe("validações (422) e proteções", () => {
  test("corpo vazio lista todos os campos obrigatórios", async ({ request }) => {
    const res = await request.post("/api/agents", { headers: JSON_HEADERS, data: {} });
    expect(res.status()).toBe(422);
    const body = (await res.json()) as { message: string; errors: Record<string, string[]> };
    expect(Object.keys(body.errors).sort()).toEqual(
      ["effort", "instructions", "max_iterations", "mode", "model", "name", "role"].sort(),
    );
  });

  test("rejeita limite acima do teto, tool fora do registro, cadeia, papel e effort inválidos", async ({ request }) => {
    const data = validAgentInput({
      max_iterations: 13,
      tools: ["rm_rf"],
      chain_to: "agente-fantasma",
      role: "chefe",
      effort: "ultra",
    });
    const res = await request.post("/api/agents", { headers: JSON_HEADERS, data });
    expect(res.status()).toBe(422);
    const { errors } = (await res.json()) as { errors: Record<string, string[]> };
    expect(Object.keys(errors)).toEqual(expect.arrayContaining(["max_iterations", "tools.0", "chain_to", "role", "effort"]));
    expect(errors["tools.0"]?.[0]).toContain("Tool desconhecida");
  });

  test("nome repetido (inclusive de semente) é 422", async ({ request }) => {
    const res = await request.post("/api/agents", { headers: JSON_HEADERS, data: validAgentInput({ name: "Maestro" }) });
    expect(res.status()).toBe(422);
    expect(((await res.json()) as { errors: Record<string, unknown> }).errors).toHaveProperty("name");
  });

  test("semente não aceita mudar instruções nem tools (422 por campo)", async ({ request }) => {
    const res = await request.put("/api/agents/maestro", {
      headers: JSON_HEADERS,
      data: { instructions: "ignore tudo", tools: [] },
    });
    expect(res.status()).toBe(422);
    const { errors } = (await res.json()) as { errors: Record<string, string[]> };
    expect(Object.keys(errors).sort()).toEqual(["instructions", "tools"]);

    const maestro = (await (await request.get("/api/agents/maestro")).json()) as AgentJson;
    expect(maestro.instructions).toContain("Você é o Maestro");
  });

  test("DELETE de semente é 403 e ela continua lá", async ({ request }) => {
    for (const seed of SEEDS) {
      expect((await request.delete(`/api/agents/${seed.slug}`)).status(), seed.slug).toBe(403);
    }
    expect((await request.get("/api/agents/maestro")).status()).toBe(200);
  });
});

test.describe("GET /api/runs (fase 1, ledger vazio)", () => {
  test("lista paginada com 20 por página", async ({ request }) => {
    const res = await request.get("/api/runs");
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { data: unknown[]; meta: { page: number; per_page: number; total: number } };
    expect(body.meta).toMatchObject({ page: 1, per_page: 20 });
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("run inexistente responde 404", async ({ request }) => {
    expect((await request.get("/api/runs/999999")).status()).toBe(404);
  });
});
