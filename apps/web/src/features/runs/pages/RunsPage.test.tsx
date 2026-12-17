import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeRun, paginate, seedAgents } from "@/test/fixtures";
import { mockFetch, nth, renderRoute } from "@/test/render";

function serve(total = 3) {
  return mockFetch((url) => {
    if (url.pathname === "/api/agents") return { body: seedAgents };
    if (url.pathname !== "/api/runs") return undefined;
    const runs = [
      makeRun({ id: 3, status: "running" }),
      makeRun({ id: 2, status: "awaiting_approval", agent_slug: "operador", trigger: "handoff" }),
      makeRun({ id: 1, status: "limit_reached", agent_slug: "pesquisador", limit_hit: "iterations" }),
    ];
    const status = url.searchParams.get("status");
    const data = status ? runs.filter((r) => r.status === status) : runs;
    return { body: paginate(data, Number(url.searchParams.get("page") ?? 1), 20, status ? data.length : total) };
  });
}

describe("lista de runs", () => {
  it("lista runs com badge de status e nome do agente", async () => {
    serve();
    renderRoute("/runs");
    const list = await screen.findByRole("list", { name: "Runs" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(within(nth(rows, 0)).getByText("Executando")).toBeInTheDocument();
    expect(within(nth(rows, 1)).getByText("Aguardando aprovação")).toBeInTheDocument();
    expect(within(nth(rows, 1)).getByText("handoff (delegado)")).toBeInTheDocument();
    await waitFor(() => expect(within(nth(rows, 2)).getByRole("link", { name: "Pesquisador" })).toHaveAttribute("href", "/runs/1"));
  });

  it("filtrar por status manda o filtro para a API", async () => {
    const spy = serve();
    renderRoute("/runs");
    await screen.findByRole("list", { name: "Runs" });
    await userEvent.selectOptions(screen.getByLabelText("Status"), "running");
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Runs" })).getAllByRole("listitem")).toHaveLength(1));
    const urls = spy.mock.calls.map((call) => String(call[0]));
    expect(urls.some((u) => u.includes("/api/runs?status=running"))).toBe(true);
    expect(screen.getByRole("button", { name: "Limpar filtros" })).toBeInTheDocument();
  });

  it("pagina quando há mais runs que cabem numa página", async () => {
    const spy = serve(45);
    renderRoute("/runs");
    const nav = await screen.findByRole("navigation", { name: "Páginas de runs" });
    expect(nav).toHaveTextContent("Página 1 de 3");
    await userEvent.click(within(nav).getByRole("button", { name: /próxima/i }));
    await waitFor(() => expect(spy.mock.calls.some((c) => String(c[0]).includes("page=2"))).toBe(true));
  });

  it("filtro sem resultado mostra estado vazio com saída", async () => {
    mockFetch((url) => (url.pathname === "/api/runs" ? { body: paginate([], 1, 20, 0) } : { body: seedAgents }));
    renderRoute("/runs?status=failed");
    expect(await screen.findByRole("heading", { name: "Nenhum run com esses filtros" })).toBeInTheDocument();
  });
});
