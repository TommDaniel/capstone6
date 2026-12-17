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
  });

  it("routing com fallback para o LLM explica o motivo", () => {
    show(makeStep(6, "routing", { summary: "LLM decidiu", router: "llm", chosen: "pesquisador", confidence: null, options: [], fallback_reason: "confiança baixa (0,41)" }));
    expect(screen.getByText("LLM do Maestro")).toBeInTheDocument();
    expect(screen.getByText(/caiu para o llm: confiança baixa/i)).toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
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

  it("retrieval e memory listam trechos e itens", () => {
    show(makeStep(3, "retrieval", { summary: "achou", query: "deploy", hits: [{ document: "guia.md", chunk_id: 1, score: 0.82, excerpt: "Use docker compose" }] }));
    expect(screen.getByText("guia.md")).toBeInTheDocument();
    expect(screen.getByText("82%")).toBeInTheDocument();
    show(makeStep(4, "memory", { summary: "lembrou", operation: "recall", items: ["prefere respostas curtas"] }));
    expect(screen.getByText("prefere respostas curtas")).toBeInTheDocument();
  });

  it("payload antigo (sem summary) não renderiza detalhe", () => {
    const { container } = show(makeStep(1, "llm_call", { model: "x" }));
    expect(container).toBeEmptyDOMElement();
  });
});
