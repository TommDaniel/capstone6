import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { seedAgents } from "@/test/fixtures";
import { mockFetch, renderRoute } from "@/test/render";

describe("página de agentes", () => {
  it("mostra um card por agente com papel, modelo, tools e selos", async () => {
    mockFetch((url) => (url.pathname === "/api/agents" ? { body: seedAgents } : undefined));
    renderRoute("/agentes");
    const list = await screen.findByRole("list", { name: "Agentes" });
    const cards = within(list).getAllByRole("article");
    expect(cards).toHaveLength(4);
    const maestro = within(list).getByRole("article", { name: "Maestro" });
    expect(within(maestro).getByText("Orquestrador")).toBeInTheDocument();
    expect(within(maestro).getByText("semente")).toBeInTheDocument();
    expect(within(maestro).getByText("revisor")).toBeInTheDocument();
    expect(within(maestro).getByText("2 tools")).toBeInTheDocument();
    const operador = within(list).getByRole("article", { name: "Operador" });
    expect(within(operador).getByText("3 tools, 1 com aprovação")).toBeInTheDocument();
    expect(within(operador).getByText("delegável")).toBeInTheDocument();
    expect(within(maestro).getByRole("link", { name: "Maestro" })).toHaveAttribute("href", "/agentes/maestro");
  });

  it("botão executar fica desabilitado com a dica da fase 2", async () => {
    mockFetch(() => ({ body: [] }));
    renderRoute("/agentes");
    const button = await screen.findByRole("button", { name: /executar agente/i });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("Disponível na fase 2");
  });

  it("estado vazio explica de onde vêm os agentes", async () => {
    mockFetch(() => ({ body: [] }));
    renderRoute("/agentes");
    expect(await screen.findByRole("heading", { name: "Nenhum agente ainda" })).toBeInTheDocument();
  });

  it("erro mostra a mensagem e permite tentar de novo", async () => {
    let calls = 0;
    mockFetch((url) => {
      if (url.pathname !== "/api/agents") return undefined;
      calls += 1;
      return calls === 1 ? { status: 500, body: { message: "API caiu" } } : { body: seedAgents };
    });
    renderRoute("/agentes");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("API caiu");
    await userEvent.click(within(alert).getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(4));
  });
});
