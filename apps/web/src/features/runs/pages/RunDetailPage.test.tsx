import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { installMockEventSource } from "@/test/eventSource";
import { makeApproval, makeRunWithSteps, seedAgents, typedSteps } from "@/test/fixtures";
import { mockFetch, nth, renderRoute, sentRequests } from "@/test/render";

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

describe("detalhe do run ao vivo (fase 2)", () => {
  it("abre o SSE, mostra 'Ao vivo', recebe steps novos e fecha no done", async () => {
    const MockES = installMockEventSource();
    let finished = false;
    const running = makeRunWithSteps({ status: "running", output: null, finished_at: null, iterations: 0, steps: [typedSteps.input], children: [] });
    mockFetch((url) => {
      if (url.pathname === "/api/runs/42") return { body: finished ? { ...running, status: "succeeded", steps: [typedSteps.input, typedSteps.llm] } : running };
      if (url.pathname === "/api/agents/maestro") return { body: seedAgents[0] };
      if (url.pathname === "/api/approvals") return { body: [] };
      return undefined;
    });
    renderRoute("/runs/42");
    await screen.findByRole("heading", { level: 1, name: "Run #42" });
    await waitFor(() => expect(MockES.instances).toHaveLength(1));
    const source = MockES.latest();
    act(() => source.open());
    expect(await screen.findByText("Ao vivo")).toBeInTheDocument();
    act(() => source.emit("step", { type: "step", step: typedSteps.llm }));
    const timeline = screen.getByRole("list", { name: "Linha do tempo dos steps" });
    expect(await within(timeline).findByText("LLM pediu a calculadora")).toBeInTheDocument();
    expect(timeline.querySelectorAll(":scope > li")).toHaveLength(2);
    expect(screen.getByRole("meter", { name: /iterações usadas: 1 de/i })).toBeInTheDocument();
    finished = true;
    act(() => source.emit("done", { type: "done", run: { ...running, status: "succeeded" } }));
    expect(source.readyState).toBe(MockES.CLOSED);
    expect(await screen.findAllByText("Concluído")).not.toHaveLength(0);
  });

  it("run aguardando aprovação mostra o cartão de decisão inline e aprova", async () => {
    installMockEventSource();
    const spy = mockFetch((url, request) => {
      if (url.pathname === "/api/runs/42") return { body: makeRunWithSteps({ status: "awaiting_approval", output: null, finished_at: null, steps: [typedSteps.approval], children: [] }) };
      if (url.pathname === "/api/agents/maestro") return { body: seedAgents[0] };
      if (url.pathname === "/api/approvals") return { body: [makeApproval()] };
      if (url.pathname === "/api/approvals/9/approve" && request.method === "POST") return { body: makeApproval({ status: "approved" }) };
      return undefined;
    });
    renderRoute("/runs/42");
    const region = await screen.findByRole("region", { name: "Aprovação pendente deste run" });
    const card = within(region).getByRole("article", { name: /create_ticket quer rodar/i });
    expect(within(card).queryByRole("link", { name: /run #42/i })).not.toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: "Aprovar" }));
    await waitFor(() => expect(sentRequests(spy, "POST")).toEqual([{ path: "/api/approvals/9/approve", body: {} }]));
  });
});
