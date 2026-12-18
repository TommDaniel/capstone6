import { render, screen } from "@testing-library/react";
import { Markdown } from "./Markdown";

function renderMd(text: string, variant?: "prose" | "compact") {
  return render(<Markdown variant={variant}>{text}</Markdown>);
}

describe("Markdown", () => {
  it("renderiza negrito, itálico, código, listas e citação", () => {
    const { container } = renderMd("**forte** e *leve* com `cmd`\n\n- um\n- dois\n\n1. a\n2. b\n\n> citado\n\n```\nfn main() {}\n```");
    expect(container.querySelector("strong")).toHaveTextContent("forte");
    expect(container.querySelector("em")).toHaveTextContent("leve");
    expect(container.querySelector("p code")).toHaveTextContent("cmd");
    expect(screen.getAllByRole("list")).toHaveLength(2);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(container.querySelector("blockquote")).toHaveTextContent("citado");
    const pre = container.querySelector("pre");
    expect(pre).toHaveTextContent("fn main() {}");
    expect(pre).toHaveAttribute("tabindex", "0");
    expect(container.textContent).not.toContain("**");
  });

  it("conta com * continua conta (não vira itálico)", () => {
    const { container } = renderMd('antes você disse "quanto é (12*7)+3?" e eu respondi "(12*7)+3 é 87".');
    expect(container.querySelector("em")).toBeNull();
    expect(container).toHaveTextContent('"quanto é (12*7)+3?" e eu respondi "(12*7)+3 é 87"');
  });

  it("quebra de linha simples vira <br>", () => {
    const { container } = renderMd("linha um\nlinha dois");
    expect(container.querySelector("p br")).not.toBeNull();
  });

  it("tabela GFM fica numa região rolável com foco", () => {
    renderMd("| a | b |\n|---|---|\n| 1 | 2 |");
    const region = screen.getByRole("region", { name: "Tabela da resposta" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("columnheader", { name: "a" })).toBeInTheDocument();
  });

  it("prose: títulos do modelo descem para h3+ (a seção é h2)", () => {
    renderMd("# Título\n\n## Sub\n\n#### Fundo");
    expect(screen.getByRole("heading", { level: 3, name: "Título" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 4, name: "Sub" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 6, name: "Fundo" })).toBeInTheDocument();
  });

  it("compact: títulos viram parágrafo (não poluem o sumário da página)", () => {
    const { container } = renderMd("# Título\n\ntexto", "compact");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(container.querySelector("p.md-h")).toHaveTextContent("Título");
  });

  it("link http(s) abre em nova aba com rel seguro", () => {
    renderMd("veja [a doc](https://example.com/doc)");
    const link = screen.getByRole("link", { name: /a doc/ });
    expect(link).toHaveAttribute("href", "https://example.com/doc");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  describe("XSS: conteúdo do modelo é não confiável", () => {
    it("<script> aparece como texto e não vira elemento", () => {
      const { container } = renderMd("antes <script>alert('x')</script> depois\n\n<script>alert(2)</script>");
      expect(container.querySelector("script")).toBeNull();
      expect(container.textContent).toContain("<script>alert('x')</script>");
    });

    it("<img onerror> não vira imagem nem atributo de evento", () => {
      const { container } = renderMd('oi <img src=x onerror="alert(1)">\n\n<img src="x" onerror="alert(2)" />');
      expect(container.querySelector("img")).toBeNull();
      expect(container.querySelector("[onerror]")).toBeNull();
      expect(container.textContent).toContain("onerror");
    });

    it("HTML de bloco (iframe, div com handler) não vira DOM", () => {
      const { container } = renderMd('<iframe src="https://evil.test"></iframe>\n\n<div onclick="alert(1)">x</div>');
      expect(container.querySelector("iframe")).toBeNull();
      expect(container.querySelector("[onclick]")).toBeNull();
    });

    it.each([
      "[clique](javascript:alert(1))",
      "[clique](JAVASCRIPT:alert(1))",
      "[clique](data:text/html;base64,PHNjcmlwdD4=)",
      "[clique](vbscript:msgbox(1))",
      "[clique](/admin)",
    ])("link inseguro %s vira texto, sem <a>", (text) => {
      const { container } = renderMd(text);
      expect(screen.queryByRole("link")).toBeNull();
      expect(container.querySelector("a")).toBeNull();
      expect(container).toHaveTextContent("clique");
    });

    it("link de referência e autolink com javascript: também caem", () => {
      const { container } = renderMd("[x][r]\n\n[r]: javascript:alert(1)\n\n<javascript:alert(1)>");
      expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    });

    it("imagem markdown não é carregada: vira link nomeado", () => {
      const { container } = renderMd("![gráfico](https://example.com/g.png)");
      expect(container.querySelector("img")).toBeNull();
      const link = screen.getByRole("link", { name: /imagem: gráfico/ });
      expect(link).toHaveAttribute("href", "https://example.com/g.png");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });

    it("imagem com src inseguro vira só o rótulo", () => {
      const { container } = renderMd("![x](javascript:alert(1))");
      expect(container.querySelector("img")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
      expect(container).toHaveTextContent("imagem: x");
    });
  });
});
