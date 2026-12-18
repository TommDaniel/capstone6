import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeMemory, seedAgents } from "@/test/fixtures";
import { mockFetch, renderRoute, sentRequests } from "@/test/render";

function serveAgents() {
  mockFetch((url) => {
    const slug = url.pathname.replace("/api/agents/", "");
    const agent = seedAgents.find((a) => a.slug === slug);
    return agent ? { body: agent } : { status: 404, body: { message: "Agente não encontrado" } };
  });
}

describe("detalhe do agente", () => {
  it("mostra instruções, tools (com a sensível marcada) e limites", async () => {
    serveAgents();
    renderRoute("/agentes/operador");
    expect(await screen.findByRole("heading", { level: 1, name: "Operador" })).toBeInTheDocument();
    const tools = screen.getByRole("list", { name: "Tools do agente" });
    expect(within(tools).getAllByRole("listitem")).toHaveLength(3);
    expect(within(tools).getByText("requer aprovação humana")).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: /máximo de iterações: 8 de 12/i })).toHaveAttribute("aria-valuenow", "8");
    expect(screen.getByRole("link", { name: /ver runs/i })).toHaveAttribute("href", "/runs?agent=operador");
  });

  it("agente sem tools explica que só usa o LLM", async () => {
    serveAgents();
    renderRoute("/agentes/revisor");
    expect(await screen.findByText(/Nenhuma tool/)).toBeInTheDocument();
  });

  it("404 vira estado de 'não encontrado'", async () => {
    serveAgents();
    renderRoute("/agentes/fantasma");
    expect(await screen.findByRole("heading", { level: 1, name: "Agente não encontrado" })).toBeInTheDocument();
  });
});

describe("memória de longo prazo do agente (fase 3)", () => {
  function serveWithMemory(options: { createStatus?: number } = {}) {
    let stored = [makeMemory(), makeMemory({ id: 2, content: "Deploy só às terças.", source_run_id: null })];
    const spy = mockFetch((url, request) => {
      if (url.pathname === "/api/agents/pesquisador") return { body: seedAgents[1] };
      if (url.pathname === "/api/memories" && request.method === "GET") return { body: stored };
      if (url.pathname === "/api/memories" && request.method === "POST") {
        if (options.createStatus === 422) return { status: 422, body: { message: "inválido", errors: { content: ["Este fato já existe."] } } };
        const created = makeMemory({ id: 3, content: String((request.body as { content: string }).content), source_run_id: null });
        stored = [created, ...stored];
        return { status: 201, body: created };
      }
      if (url.pathname === "/api/memories/1" && request.method === "DELETE") {
        stored = stored.filter((memory) => memory.id !== 1);
        return { status: 204 };
      }
      return undefined;
    });
    return spy;
  }

  it("lista os fatos com a origem (run ou cadastro manual)", async () => {
    serveWithMemory();
    renderRoute("/agentes/pesquisador");
    const section = await screen.findByRole("region", { name: "Memória de longo prazo" });
    const list = await within(section).findByRole("list", { name: "Fatos lembrados" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByRole("link", { name: "Abrir run de origem #42" })).toHaveAttribute("href", "/runs/42");
    expect(within(list).getByText("cadastro manual")).toBeInTheDocument();
  });

  it("adiciona um fato manualmente (valida o mínimo antes)", async () => {
    const spy = serveWithMemory();
    renderRoute("/agentes/pesquisador");
    const form = await screen.findByRole("form", { name: "Adicionar fato" });
    const field = within(form).getByRole("textbox", { name: "Novo fato" });
    await userEvent.type(field, "abc");
    await userEvent.click(within(form).getByRole("button", { name: "Lembrar fato" }));
    expect(within(form).getByText(/pelo menos 5/)).toBeInTheDocument();
    await userEvent.type(field, " o runbook fica no wiki");
    await userEvent.click(within(form).getByRole("button", { name: "Lembrar fato" }));
    await waitFor(() => expect(sentRequests(spy, "POST")).toEqual([{ path: "/api/memories", body: { agent_slug: "pesquisador", content: "abc o runbook fica no wiki" } }]));
    expect(await screen.findByText("abc o runbook fica no wiki")).toBeInTheDocument();
    expect(field).toHaveValue("");
  });

  it("422 aparece no campo do fato", async () => {
    serveWithMemory({ createStatus: 422 });
    renderRoute("/agentes/pesquisador");
    const form = await screen.findByRole("form", { name: "Adicionar fato" });
    await userEvent.type(within(form).getByRole("textbox", { name: "Novo fato" }), "Deploy só às terças.");
    await userEvent.click(within(form).getByRole("button", { name: "Lembrar fato" }));
    expect(await within(form).findByText("Este fato já existe.")).toBeInTheDocument();
  });

  it("esquecer pede confirmação em linha; Manter devolve o foco", async () => {
    const spy = serveWithMemory();
    renderRoute("/agentes/pesquisador");
    const forget = await screen.findByRole("button", { name: /esquecer: o time prefere/i });
    await userEvent.click(forget);
    const confirm = screen.getByRole("group", { name: /confirmar: esquecer/i });
    expect(within(confirm).getByRole("button", { name: "Manter" })).toHaveFocus();
    await userEvent.click(within(confirm).getByRole("button", { name: "Manter" }));
    expect(screen.getByRole("button", { name: /esquecer: o time prefere/i })).toHaveFocus();
    expect(sentRequests(spy, "DELETE")).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: /esquecer: o time prefere/i }));
    await userEvent.click(within(screen.getByRole("group", { name: /confirmar: esquecer/i })).getByRole("button", { name: "Esquecer" }));
    await waitFor(() => expect(screen.queryByText("O time prefere respostas com link do runbook.")).not.toBeInTheDocument());
    expect(sentRequests(spy, "DELETE")).toEqual([{ path: "/api/memories/1", body: undefined }]);
  });
});
