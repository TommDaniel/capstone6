import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeRun, makeRunWithSteps, seedAgents } from "@/test/fixtures";
import { mockFetch, renderRoute, sentRequests } from "@/test/render";

function serve({ startStatus = 202, startBody }: { startStatus?: number; startBody?: unknown } = {}) {
  return mockFetch((url, request) => {
    if (url.pathname === "/api/agents") return { body: seedAgents };
    if (url.pathname === "/api/runs" && request.method === "POST") return { status: startStatus, body: startBody ?? makeRun({ id: 77, status: "queued" }) };
    if (url.pathname === "/api/runs") return { body: { data: [], meta: { page: 1, per_page: 20, total: 0 } } };
    if (url.pathname === "/api/runs/77") return { body: makeRunWithSteps({ id: 77, status: "succeeded", steps: [], children: [] }) };
    if (url.pathname.startsWith("/api/agents/")) return { body: seedAgents[2] };
    return { body: [] };
  });
}

async function openDialog() {
  await userEvent.click(await screen.findByRole("button", { name: "Executar agente" }));
  return screen.findByRole("dialog", { name: "Executar agente" });
}

describe("diálogo Executar agente", () => {
  it("atalho de demo preenche o pedido, escolhe o agente e o POST leva ao run", async () => {
    const spy = serve();
    const { router } = renderRoute("/runs");
    const dialog = await openDialog();
    const input = within(dialog).getByRole("textbox", { name: "Pedido" });
    expect(input).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: /usar exemplo #calc/i }));
    expect(input).toHaveValue("#calc quanto é (12*7)+3?");
    expect(within(dialog).getByRole("combobox", { name: "Agente" })).toHaveValue("operador");
    expect(within(dialog).getByRole("radio", { name: /loop/ })).toBeChecked();
    await userEvent.click(within(dialog).getByRole("radio", { name: /single-shot/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Executar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/runs/77"));
    expect(sentRequests(spy, "POST")).toEqual([{ path: "/api/runs", body: { agent_slug: "operador", input: "#calc quanto é (12*7)+3?", mode: "single_shot" } }]);
  });

  it("pedido vazio não envia e mostra o erro no campo", async () => {
    const spy = serve();
    renderRoute("/runs");
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "Executar" }));
    expect(within(dialog).getByText("Escreva o pedido para o agente.")).toBeInTheDocument();
    expect(within(dialog).getByRole("textbox", { name: "Pedido" })).toHaveAttribute("aria-invalid", "true");
    expect(sentRequests(spy, "POST")).toHaveLength(0);
  });

  it("422 da API aparece no campo certo", async () => {
    serve({ startStatus: 422, startBody: { message: "Dados inválidos", errors: { input: ["O pedido é longo demais."] } } });
    renderRoute("/runs");
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Pedido" }), "oi");
    await userEvent.click(within(dialog).getByRole("button", { name: "Executar" }));
    expect(await within(dialog).findByText("O pedido é longo demais.")).toBeInTheDocument();
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Dados inválidos");
  });

  it("Esc (evento cancel do <dialog>) e o botão Fechar fecham o diálogo", async () => {
    serve();
    renderRoute("/runs");
    const dialog = await openDialog();
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const again = await openDialog();
    await userEvent.click(within(again).getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("no detalhe do agente o diálogo já abre com o agente e o modo padrão dele", async () => {
    serve();
    renderRoute("/agentes/operador");
    await userEvent.click(await screen.findByRole("button", { name: "Executar Operador" }));
    const dialog = await screen.findByRole("dialog", { name: "Executar Operador" });
    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: "Agente" })).toHaveValue("operador"));
    expect(within(dialog).getByRole("radio", { name: /loop/ })).toBeChecked();
  });
});
