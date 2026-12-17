import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeApproval, seedAgents } from "@/test/fixtures";
import { mockFetch, nth, renderRoute, sentRequests } from "@/test/render";

function serve(approvals = [makeApproval(), makeApproval({ id: 10, run_id: 50, arguments: { title: "Outro" } })]) {
  return mockFetch((url, request) => {
    if (url.pathname === "/api/approvals") return { body: approvals };
    if (url.pathname === "/api/agents") return { body: seedAgents };
    if (request.method === "POST" && url.pathname.startsWith("/api/approvals/")) return { body: makeApproval({ status: "approved" }) };
    return undefined;
  });
}

describe("aprovações (HITL)", () => {
  it("lista as pendentes com agente, tool, argumentos e run de origem; badge na navegação", async () => {
    serve();
    renderRoute("/aprovacoes");
    const list = await screen.findByRole("list", { name: "Aprovações pendentes" });
    const cards = within(list).getAllByRole("article");
    expect(cards).toHaveLength(2);
    const first = nth(cards, 0);
    expect(within(first).getByRole("heading", { name: /create_ticket quer rodar/i })).toBeInTheDocument();
    expect(await within(first).findByText("Operador")).toBeInTheDocument();
    expect(within(first).getByLabelText("Argumentos de create_ticket")).toHaveTextContent('"title": "Login retorna 500"');
    expect(within(first).getByRole("link", { name: /run #42/i })).toHaveAttribute("href", "/runs/42");
    const nav = nth(screen.getAllByRole("navigation", { name: "Principal" }), 0);
    expect(within(nav).getByRole("link", { name: /aprovações\s*\(2 pendentes\)/i })).toBeInTheDocument();
  });

  it("aprovar envia POST .../approve e tira o cartão da lista", async () => {
    const spy = serve();
    renderRoute("/aprovacoes");
    const list = await screen.findByRole("list", { name: "Aprovações pendentes" });
    await userEvent.click(within(nth(within(list).getAllByRole("article"), 0)).getByRole("button", { name: "Aprovar" }));
    await waitFor(() => expect(sentRequests(spy, "POST")).toEqual([{ path: "/api/approvals/9/approve", body: {} }]));
  });

  it("negar exige motivo e envia o motivo no POST .../deny", async () => {
    const spy = serve([makeApproval()]);
    renderRoute("/aprovacoes");
    const card = await screen.findByRole("article", { name: /create_ticket/i });
    await userEvent.click(within(card).getByRole("button", { name: "Negar" }));
    const reason = within(card).getByRole("textbox", { name: /motivo da negação/i });
    expect(reason).toHaveFocus();
    await userEvent.click(within(card).getByRole("button", { name: "Confirmar negação" }));
    expect(within(card).getByText("Escreva o motivo para negar.")).toBeInTheDocument();
    expect(sentRequests(spy, "POST")).toHaveLength(0);
    await userEvent.type(reason, "ticket duplicado");
    await userEvent.click(within(card).getByRole("button", { name: "Confirmar negação" }));
    await waitFor(() => expect(sentRequests(spy, "POST")).toEqual([{ path: "/api/approvals/9/deny", body: { reason: "ticket duplicado" } }]));
  });

  it("sem pendentes mostra o estado vazio que ensina a testar", async () => {
    serve([]);
    renderRoute("/aprovacoes");
    expect(await screen.findByRole("heading", { name: "Nada esperando por você" })).toBeInTheDocument();
  });
});
