import type { RunStep } from "@colmeia/contracts";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { makeStep, typedSteps } from "@/test/fixtures";
import { StepDetail } from "./StepDetail";

function show(step: RunStep) {
  return render(
    <MemoryRouter>
      <StepDetail step={step} />
    </MemoryRouter>,
  );
}

describe("StepDetail: renderização por kind", () => {
  it("llm_call mostra modelo, provedor, effort, tokens, custo, fim e tools pedidas", () => {
    show(typedSteps.llm);
    expect(screen.getByText("gpt-6-luna")).toBeInTheDocument();
    expect(screen.getByText("DeepInfra")).toBeInTheDocument();
    expect(screen.getByText("baixo")).toBeInTheDocument();
    expect(screen.getByText("420 → 18")).toBeInTheDocument();
    expect(screen.getByText("pediu tools")).toBeInTheDocument();
    const calls = screen.getByRole("list", { name: "Tools pedidas pelo LLM" });
    expect(within(calls).getByText("calculator(expression: (12*7)+3)")).toBeInTheDocument();
  });

  it("tool_call mostra a chamada; tool_result mostra ok/erro e truncado", () => {
    show(typedSteps.toolCall);
    expect(screen.getByText("calculator(expression: (12*7)+3)")).toBeInTheDocument();
    show(makeStep(5, "tool_result", { summary: "falhou", tool_call_id: "c", tool: "fetch_url", ok: false, output: "domínio fora da lista", truncated: true }));
    expect(screen.getByText("erro")).toBeInTheDocument();
    expect(screen.getByText("truncado")).toBeInTheDocument();
    expect(screen.getByText("domínio fora da lista")).toBeInTheDocument();
  });

  it("routing mostra roteador, escolhido, confiança como meter e opções", () => {
    show(typedSteps.routing);
    expect(screen.getByText("JEV")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "operador" })).toHaveAttribute("href", "/agentes/operador");
    expect(screen.getByRole("meter", { name: "Confiança do roteador" })).toHaveAttribute("aria-valuenow", "87");
    expect(screen.getByText("87%")).toBeInTheDocument();
    const options = screen.getByRole("list", { name: "Opções do roteador" });
    expect(within(options).getByText(/escolhido/)).toBeInTheDocument();
    expect(screen.getByText("decisão < US$ 0,0001")).toBeInTheDocument();
  });

  it("routing com fallback para o LLM explica o motivo", () => {
    show(makeStep(6, "routing", { summary: "LLM decidiu", router: "llm", chosen: "pesquisador", confidence: null, options: [], fallback_reason: "confiança baixa (0,41)", cost_usd: 0 }));
    expect(screen.getByText("LLM do Maestro")).toBeInTheDocument();
    expect(screen.getByText(/caiu para o llm: confiança baixa/i)).toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
    expect(screen.queryByText(/^decisão/)).not.toBeInTheDocument();
  });

  it("guardrail mostra veredito (pass/mask/block), estágio e regra", () => {
    show(typedSteps.guardrail);
    expect(screen.getByText("passou")).toBeInTheDocument();
    expect(screen.getByText("entrada")).toBeInTheDocument();
    expect(screen.getByText("prompt_injection")).toBeInTheDocument();
    show(typedSteps.maskGuardrail);
    expect(screen.getByText("mascarou")).toBeInTheDocument();
    show(typedSteps.blockGuardrail);
    expect(screen.getByText("bloqueou")).toBeInTheDocument();
  });

  it("approval mostra a decisão e leva às aprovações quando pedida", () => {
    show(typedSteps.approval);
    expect(screen.getByText("pedida")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /abrir aprovações/i })).toHaveAttribute("href", "/aprovacoes");
    show(makeStep(8, "approval", { summary: "negada", approval_id: 9, tool: "create_ticket", decision: "denied", reason: "duplicado" }));
    expect(screen.getByText("negada")).toBeInTheDocument();
    expect(screen.getByText("“duplicado”")).toBeInTheDocument();
  });

  it("handoff tem link para o run filho", () => {
    show(typedSteps.handoff);
    expect(screen.getByRole("link", { name: /abrir run filho #43/i })).toHaveAttribute("href", "/runs/43");
    expect(screen.getByText("Calcular réplicas")).toBeInTheDocument();
  });

  it("error mostra o limite atingido; input/output mostram o texto", () => {
    show(typedSteps.error);
    expect(screen.getByText("limite de iterações atingido")).toBeInTheDocument();
    show(typedSteps.input);
    expect(screen.getByText("#calc quanto é (12*7)+3?")).toBeInTheDocument();
    show(typedSteps.output);
    expect(screen.getByText("O resultado é 87.")).toBeInTheDocument();
  });

  it("retrieval mostra a consulta, cada trecho com score (meter), documento e termos destacados", () => {
    show(makeStep(3, "retrieval", {
      summary: "achou 2 trechos",
      query: "como fazer deploy",
      hits: [
        { document: "guia.md", chunk_id: 1, score: 0.82, excerpt: "Use docker compose para o deploy." },
        { document: "faq.md", chunk_id: 9, score: 0.4, excerpt: "Outra coisa." },
      ],
    }));
    expect(screen.getByText("como fazer deploy")).toBeInTheDocument();
    const hits = screen.getByRole("list", { name: "Trechos encontrados" });
    expect(within(hits).getAllByRole("listitem")).toHaveLength(2);
    expect(within(hits).getByText("guia.md")).toBeInTheDocument();
    expect(within(hits).getByRole("meter", { name: "Similaridade do trecho 1" })).toHaveAttribute("aria-valuenow", "82");
    expect(within(hits).getByText("82%")).toBeInTheDocument();
    expect(hits.querySelector("mark")).toHaveTextContent("deploy");
    show(makeStep(4, "retrieval", { summary: "nada", query: "x", hits: [] }));
    expect(screen.getByText(/nenhum trecho passou do limiar/i)).toBeInTheDocument();
  });

  it("memory mostra a operação e os itens (recall, remember, soft_window)", () => {
    show(makeStep(4, "memory", { summary: "lembrou", operation: "recall", items: ["prefere respostas curtas"] }));
    expect(screen.getByText("lembrou")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Fatos lembrados" })).getByText("prefere respostas curtas")).toBeInTheDocument();
    show(makeStep(5, "memory", { summary: "guardou", operation: "remember", items: ["deploy às terças"] }));
    expect(screen.getByRole("list", { name: "Fatos guardados" })).toBeInTheDocument();
    const window = Array.from({ length: 8 }, (_, index) => `troca ${index + 1}`);
    show(makeStep(6, "memory", { summary: "janela", operation: "soft_window", items: window }));
    const turns = screen.getByRole("list", { name: "Trocas anteriores" });
    expect(turns.tagName).toBe("OL");
    expect(within(turns).getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getByText("e mais 2 no payload")).toBeInTheDocument();
  });

  it("llm_call e output renderizam o markdown do modelo (sem símbolos crus nem HTML ativo)", () => {
    const content = "**Resumo**\n\n- `kubectl` <img src=x onerror=alert(1)>\n- [doc](javascript:alert(1))";
    const { container } = show(
      makeStep(3, "llm_call", { summary: "respondeu", iteration: 1, model: "openai/x", tokens_in: 1, tokens_out: 1, cost_usd: 0, finish_reason: "stop", content }),
    );
    expect(container.querySelector("strong")).toHaveTextContent("Resumo");
    expect(container.querySelector("li code")).toHaveTextContent("kubectl");
    expect(container.querySelector("img, script, a[href^='javascript']")).toBeNull();
    expect(container.textContent).not.toContain("**");
    show(makeStep(9, "output", { summary: "fim", text: "## Pronto\n\n1. um" }));
    expect(screen.getByText("Pronto")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Pronto" })).toBeNull();
  });

  it("payload antigo (sem summary) não renderiza detalhe", () => {
    const { container } = show(makeStep(1, "llm_call", { model: "x" }));
    expect(container).toBeEmptyDOMElement();
  });
});
