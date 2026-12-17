import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, nth, renderRoute } from "@/test/render";

describe("app shell", () => {
  it("tem navegação principal com as 4 áreas e marca a atual", async () => {
    mockFetch(() => ({ body: [] }));
    renderRoute("/aprovacoes");
    const navs = await screen.findAllByRole("navigation", { name: "Principal" });
    const links = within(nth(navs, 0)).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Agentes", "Runs", "Aprovaçõesem breve", "Conhecimentoem breve"]);
    expect(within(nth(navs, 0)).getByRole("link", { name: /aprovações/i })).toHaveAttribute("aria-current", "page");
    expect(await screen.findByRole("heading", { level: 1, name: "Aprovações" })).toBeInTheDocument();
  });

  it("raiz redireciona para agentes e status da API aparece on-line", async () => {
    mockFetch(() => ({ body: [] }));
    renderRoute("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Agentes" })).toBeInTheDocument();
    expect(await screen.findByText("API on-line")).toBeInTheDocument();
  });

  it("status mostra API fora do ar quando /up falha", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    renderRoute("/conhecimento");
    expect(await screen.findByText("API fora do ar")).toBeInTheDocument();
  });

  it("alterna o tema e guarda a escolha", async () => {
    mockFetch(() => ({ body: [] }));
    renderRoute("/conhecimento");
    await userEvent.click(await screen.findByRole("button", { name: "Mudar para tema claro" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("colmeia-theme")).toBe("light");
    await userEvent.click(screen.getByRole("button", { name: "Mudar para tema escuro" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("rota desconhecida mostra página não encontrada", async () => {
    mockFetch(() => ({ body: [] }));
    renderRoute("/nada-aqui");
    expect(await screen.findByRole("heading", { level: 1, name: "Página não encontrada" })).toBeInTheDocument();
  });
});
