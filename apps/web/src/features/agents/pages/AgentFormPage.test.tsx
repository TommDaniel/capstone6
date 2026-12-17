import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeAgent, modelCatalog, seedAgents, toolCatalog } from "@/test/fixtures";
import { mockFetch, renderRoute, sentRequests } from "@/test/render";

const dynamic = makeAgent({ id: 9, slug: "analista", name: "Analista", role: "custom", is_seed: false, chain_to: null, tools: ["calculator"], model: "openai/gpt-6-luna" });

type Reply = { status?: number; body?: unknown };

function serve(overrides: { create?: Reply; update?: Reply; remove?: Reply } = {}) {
  return mockFetch((url, request) => {
    const key = `${request.method} ${url.pathname}`;
    const routes: Record<string, Reply | undefined> = {
      "GET /api/agents": { body: [...seedAgents, dynamic] },
      "GET /api/tools": { body: toolCatalog },
      "GET /api/models": { body: modelCatalog },
      "GET /api/agents/maestro": { body: seedAgents[0] },
      "GET /api/agents/analista": { body: dynamic },
      "POST /api/agents": overrides.create ?? { status: 201, body: { ...dynamic, slug: "contador", name: "Contador" } },
      "PUT /api/agents/maestro": overrides.update ?? { body: seedAgents[0] },
      "PUT /api/agents/analista": overrides.update ?? { body: dynamic },
      "DELETE /api/agents/analista": overrides.remove ?? { status: 204 },
    };
    return routes[key] ?? { body: [] };
  });
}

describe("criar agente", () => {
  it("valida antes de enviar e mostra o erro ao lado do campo", async () => {
    const spy = serve();
    renderRoute("/agentes/novo");
    await userEvent.click(await screen.findByRole("button", { name: "Criar agente" }));
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Dê um nome ao agente.")).toBeInTheDocument();
    expect(screen.getByText("Escreva as instruções (o system prompt).")).toBeInTheDocument();
    expect(sentRequests(spy, "POST")).toHaveLength(0);
  });

  it("tools vêm do registro (sensível marcada) e o POST leva ao agente criado", async () => {
    const spy = serve();
    const { router } = renderRoute("/agentes/novo");
    await userEvent.type(await screen.findByRole("textbox", { name: "Nome" }), "Novo");
    await userEvent.type(screen.getByRole("textbox", { name: /instruções/i }), "Ajude com contas.");
    const tools = await screen.findByRole("list", { name: "Tools disponíveis" });
    expect(within(tools).getByText("aprovação humana")).toBeInTheDocument();
    await userEvent.click(within(tools).getByRole("checkbox", { name: /calculator/ }));
    await userEvent.click(screen.getByRole("button", { name: "Criar agente" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/agentes/contador"));
    const [post] = sentRequests(spy, "POST");
    expect(post?.body).toMatchObject({ name: "Novo", instructions: "Ajude com contas.", tools: ["calculator"], model: "typesafe/jev-router", max_iterations: 6 });
  });

  it("effort mostra só os níveis do modelo escolhido no combobox", async () => {
    serve();
    renderRoute("/agentes/novo");
    const combo = await screen.findByRole("combobox", { name: "Modelo" });
    const effort = screen.getByRole("group", { name: /effort/i });
    expect(within(effort).getAllByRole("radio")).toHaveLength(7); // JEV Router: todos
    await userEvent.click(combo);
    const listbox = await screen.findByRole("listbox", { name: "Modelos" });
    expect(within(listbox).getAllByRole("option")[0]).toHaveTextContent("Automático (JEV Router)");
    await userEvent.type(combo, "deepseek");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(combo).toHaveValue("deepseek/deepseek-v4.1-flash");
    const radios = within(screen.getByRole("group", { name: /effort/i })).getAllByRole("radio");
    expect(radios.map((radio) => radio.getAttribute("value"))).toEqual(["none", "high"]);
    expect(screen.getByRole("radio", { name: "alto" })).toBeChecked(); // "baixo" não existe neste modelo
  });

  it("422 da API aparece no campo e some quando o campo muda", async () => {
    serve({ create: { status: 422, body: { message: "Dados inválidos", errors: { name: ["Esse nome já existe."] } } } });
    renderRoute("/agentes/novo");
    const name = await screen.findByRole("textbox", { name: "Nome" });
    await userEvent.type(name, "Maestro");
    await userEvent.type(screen.getByRole("textbox", { name: /instruções/i }), "x");
    await userEvent.click(screen.getByRole("button", { name: "Criar agente" }));
    expect(await screen.findByText("Esse nome já existe.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Dados inválidos");
    await userEvent.type(name, "2");
    expect(screen.queryByText("Esse nome já existe.")).not.toBeInTheDocument();
  });
});

describe("editar agente", () => {
  it("semente: campos do código são somente leitura e o PUT leva só o que mudou", async () => {
    const spy = serve();
    renderRoute("/agentes/maestro/editar");
    const name = await screen.findByRole("textbox", { name: /nome/i });
    expect(name).toHaveAttribute("readonly");
    expect(screen.getByRole("textbox", { name: /instruções/i })).toHaveAttribute("readonly");
    expect(screen.getByRole("checkbox", { name: /delegável/i })).toBeDisabled();
    expect(screen.getByRole("note")).toHaveTextContent("Agente semente");
    const iterations = screen.getByRole("spinbutton", { name: /máximo de iterações/i });
    await userEvent.clear(iterations);
    await userEvent.type(iterations, "4");
    await userEvent.click(screen.getByRole("radio", { name: "Menor preço" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(sentRequests(spy, "PUT")).toEqual([{ path: "/api/agents/maestro", body: { provider_prefs: { sort: "price" }, max_iterations: 4 } }]));
  });

  it("excluir agente dinâmico pede confirmação e explica o 409 (tem runs)", async () => {
    const spy = serve({ remove: { status: 409, body: { message: "Conflito" } } });
    renderRoute("/agentes/analista/editar");
    await userEvent.click(await screen.findByRole("button", { name: "Excluir agente" }));
    const dialog = await screen.findByRole("dialog", { name: "Excluir Analista?" });
    expect(within(dialog).getByRole("button", { name: "Manter agente" })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: "Excluir definitivamente" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("já tem runs no ledger");
    expect(sentRequests(spy, "DELETE")).toEqual([{ path: "/api/agents/analista", body: undefined }]);
  });

  it("semente não tem zona de exclusão", async () => {
    serve();
    renderRoute("/agentes/maestro/editar");
    await screen.findByRole("textbox", { name: /nome/i });
    expect(screen.queryByRole("button", { name: "Excluir agente" })).not.toBeInTheDocument();
  });
});
