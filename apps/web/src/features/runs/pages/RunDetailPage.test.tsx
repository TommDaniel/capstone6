import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeRunWithSteps, seedAgents } from "@/test/fixtures";
import { mockFetch, nth, renderRoute } from "@/test/render";

function serve() {
  mockFetch((url) => {
    if (url.pathname === "/api/runs/42") return { body: makeRunWithSteps() };
    if (url.pathname === "/api/agents/maestro") return { body: seedAgents[0] };
    return undefined;
  });
}

describe("detalhe do run", () => {
  it("mostra métricas, resposta, linha do tempo e runs filhos", async () => {
    serve();
    renderRoute("/runs/42");
    expect(await screen.findByRole("heading", { level: 1, name: "Run #42" })).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: /iterações usadas: 3 de/i })).toBeInTheDocument();
    expect(screen.getByText(/8 réplicas \(1200/)).toBeInTheDocument();
    const timeline = screen.getByRole("list", { name: "Linha do tempo dos steps" });
    const steps = within(timeline).getAllByRole("listitem");
    expect(steps).toHaveLength(6);
    expect(within(nth(steps, 3)).getByRole("heading", { name: "Chamada de tool" })).toBeInTheDocument();
    expect(within(nth(steps, 3)).getByText("calculator(expression: 1200/150)")).toBeInTheDocument();
    const children = screen.getByRole("list", { name: "Runs filhos" });
    expect(within(children).getByRole("link")).toHaveAttribute("href", "/runs/43");
  });

  it("expande e recolhe o payload JSON de um step", async () => {
    serve();
    renderRoute("/runs/42");
    await screen.findByRole("heading", { level: 1, name: "Run #42" });
    const toggle = screen.getByRole("button", { name: /ver payload do step 4/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    const close = screen.getByRole("button", { name: /esconder payload do step 4/i });
    expect(close).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("Payload em JSON")).toHaveTextContent('"expression": "1200/150"');
  });

  it("id inválido ou inexistente mostra 'não encontrado'", async () => {
    serve();
    renderRoute("/runs/999");
    expect(await screen.findByRole("heading", { level: 1, name: "Run não encontrado" })).toBeInTheDocument();
  });
});
