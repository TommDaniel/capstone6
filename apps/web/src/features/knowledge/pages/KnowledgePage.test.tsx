import type { KnowledgeDocument } from "@colmeia/contracts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeDocument, makeHit } from "@/test/fixtures";
import { mockFetch, renderRoute, sentRequests } from "@/test/render";

/** API de conhecimento em memória: GET/POST/DELETE de documentos e a busca. */
function serveKnowledge(initial: KnowledgeDocument[] = [makeDocument()], options: { ingestStatus?: number } = {}) {
  let docs = [...initial];
  return mockFetch((url, request) => {
    if (url.pathname === "/api/knowledge/documents" && request.method === "GET") return { body: docs };
    if (url.pathname === "/api/knowledge/documents" && request.method === "POST") {
      if (options.ingestStatus === 422) return { status: 422, body: { message: "Dados inválidos", errors: { title: ["Já existe um documento com este título."] } } };
      const created = makeDocument({ id: 99, title: "Guia de rollback", source: "rollback.md", chunks_count: 3 });
      docs = [created, ...docs];
      return { status: 201, body: created };
    }
    if (url.pathname.startsWith("/api/knowledge/documents/") && request.method === "DELETE") {
      const id = Number(url.pathname.split("/").at(-1));
      docs = docs.filter((doc) => doc.id !== id);
      return { status: 204 };
    }
    if (url.pathname === "/api/knowledge/search") {
      return { body: [makeHit(), makeHit({ chunk_id: 13, score: 0.41, document: "FAQ", source: "https://wiki.exemplo.dev/faq", excerpt: "Sem relação." })] };
    }
    return undefined;
  });
}

describe("página Conhecimento", () => {
  it("lista documentos com fonte, trechos, tamanho e data", async () => {
    serveKnowledge([makeDocument(), makeDocument({ id: 2, title: "FAQ", source: "https://wiki.exemplo.dev/faq", chunks_count: 1 })]);
    renderRoute("/conhecimento");
    const list = await screen.findByRole("list", { name: "Documentos" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0] as HTMLElement).getByRole("heading", { name: "Manual de deploy" })).toBeInTheDocument();
    expect(within(items[0] as HTMLElement).getByText("7 trechos")).toBeInTheDocument();
    expect(within(items[0] as HTMLElement).getByText("12.480")).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByRole("link", { name: /wiki\.exemplo\.dev\/faq/ })).toHaveAttribute("target", "_blank");
    expect(screen.getByText(/2 documentos · 8 trechos/)).toBeInTheDocument();
  });

  it("base vazia ensina o próximo passo e leva o foco ao formulário", async () => {
    serveKnowledge([]);
    renderRoute("/conhecimento");
    await userEvent.click(await screen.findByRole("button", { name: "Adicionar o primeiro documento" }));
    expect(screen.getByRole("textbox", { name: "Título" })).toHaveFocus();
  });

  it("valida, ingere e mostra quantos trechos o documento virou", async () => {
    const spy = serveKnowledge();
    renderRoute("/conhecimento");
    const form = await screen.findByRole("form", { name: "Adicionar documento" });
    await userEvent.click(within(form).getByRole("button", { name: "Adicionar à base" }));
    expect(within(form).getByRole("textbox", { name: "Título" })).toHaveFocus();
    expect(within(form).getByText("Dê um título ao documento.")).toBeInTheDocument();
    expect(sentRequests(spy, "POST")).toHaveLength(0);

    await userEvent.type(within(form).getByRole("textbox", { name: "Título" }), "Guia de rollback");
    await userEvent.type(within(form).getByRole("textbox", { name: /conteúdo/i }), "Para voltar a versão, rode o rollback.");
    await userEvent.click(within(form).getByRole("button", { name: "Adicionar à base" }));
    expect(await within(form).findByRole("status")).toHaveTextContent("Guia de rollback entrou na base em 3 trechos.");
    expect(sentRequests(spy, "POST")).toEqual([
      { path: "/api/knowledge/documents", body: { title: "Guia de rollback", content: "Para voltar a versão, rode o rollback." } },
    ]);
    const list = screen.getByRole("list", { name: "Documentos" });
    expect(await within(list).findByRole("heading", { name: "Guia de rollback" })).toBeInTheDocument();
    expect(within(form).getByRole("textbox", { name: "Título" })).toHaveValue("");
  });

  it("422 da API aparece no campo certo", async () => {
    serveKnowledge([makeDocument()], { ingestStatus: 422 });
    renderRoute("/conhecimento");
    const form = await screen.findByRole("form", { name: "Adicionar documento" });
    await userEvent.type(within(form).getByRole("textbox", { name: "Título" }), "Manual de deploy");
    await userEvent.type(within(form).getByRole("textbox", { name: /conteúdo/i }), "texto");
    await userEvent.click(within(form).getByRole("button", { name: "Adicionar à base" }));
    expect(await within(form).findByText("Já existe um documento com este título.")).toBeInTheDocument();
    expect(within(form).getByRole("textbox", { name: "Título" })).toHaveAttribute("aria-invalid", "true");
  });

  it("carrega um .md no navegador e sugere título e fonte; recusa outros tipos", async () => {
    serveKnowledge();
    renderRoute("/conhecimento");
    const form = await screen.findByRole("form", { name: "Adicionar documento" });
    const input = within(form).getByLabelText("Carregar arquivo .md ou .txt");
    await userEvent.upload(input, new File(["# Runbook\n\nReinicie o worker."], "runbook-de-plantao.md", { type: "text/markdown" }));
    await waitFor(() => expect(within(form).getByRole("textbox", { name: /conteúdo/i })).toHaveValue("# Runbook\n\nReinicie o worker."));
    expect(within(form).getByRole("textbox", { name: "Título" })).toHaveValue("runbook de plantao");
    expect(within(form).getByRole("textbox", { name: /fonte/i })).toHaveValue("runbook-de-plantao.md");

    await userEvent.upload(input, new File(["%PDF"], "manual.pdf", { type: "application/pdf" }), { applyAccept: false });
    expect(await within(form).findByText(/só arquivos de texto/i)).toBeInTheDocument();
  });

  it("exclui com confirmação em diálogo (Manter não apaga)", async () => {
    const spy = serveKnowledge();
    renderRoute("/conhecimento");
    await userEvent.click(await screen.findByRole("button", { name: "Excluir Manual de deploy" }));
    const dialog = screen.getByRole("dialog", { name: "Excluir “Manual de deploy”?" });
    expect(within(dialog).getByRole("button", { name: "Manter documento" })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: "Manter documento" }));
    expect(sentRequests(spy, "DELETE")).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: "Excluir Manual de deploy" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Excluir documento" }));
    await waitFor(() => expect(sentRequests(spy, "DELETE")).toEqual([{ path: "/api/knowledge/documents/1", body: undefined }]));
    expect(await screen.findByText("A base ainda está vazia")).toBeInTheDocument();
  });

  it("laboratório de busca mostra hits com score, fonte e termos destacados", async () => {
    const spy = serveKnowledge();
    renderRoute("/conhecimento");
    const search = await screen.findByRole("search", { name: "Buscar na base" });
    await userEvent.type(within(search).getByRole("searchbox", { name: "Consulta" }), "configuracao do deploy");
    await userEvent.click(within(search).getByRole("radio", { name: "3" }));
    await userEvent.click(within(search).getByRole("button", { name: "Buscar" }));
    const results = await screen.findByRole("list", { name: "Resultados da busca" });
    const hits = within(results).getAllByRole("listitem");
    expect(hits).toHaveLength(2);
    expect(within(hits[0] as HTMLElement).getByRole("meter", { name: "Similaridade do resultado 1" })).toHaveAttribute("aria-valuenow", "83");
    expect(within(hits[0] as HTMLElement).getByText("docs/deploy.md")).toBeInTheDocument();
    const marks = (hits[0] as HTMLElement).querySelectorAll("mark");
    expect([...marks].map((mark) => mark.textContent)).toEqual(["deploy", "configuração"]);
    expect(String(spy.mock.calls.find(([input]) => String(input).includes("/search"))?.[0])).toContain("q=configuracao+do+deploy&top_k=3");
  });

  it("consulta da URL já abre com resultado", async () => {
    serveKnowledge();
    renderRoute("/conhecimento?q=deploy");
    expect(await screen.findByText(/2 trechos para “deploy”/)).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Consulta" })).toHaveValue("deploy");
  });
});
