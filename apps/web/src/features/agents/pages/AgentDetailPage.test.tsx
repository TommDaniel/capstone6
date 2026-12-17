import { screen, within } from "@testing-library/react";
import { seedAgents } from "@/test/fixtures";
import { mockFetch, renderRoute } from "@/test/render";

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
