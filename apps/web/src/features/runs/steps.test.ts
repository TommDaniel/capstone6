import { formatToolCall, summarizeStep } from "./steps";
import { isActiveStatus, isRunStatus, limitLabel } from "./status";
import { parsePage, parseRunId } from "./params";

describe("steps", () => {
  it("resume tool_call como chamada de função", () => {
    expect(summarizeStep({ kind: "tool_call", payload: { tool: "calculator", arguments: { expression: "1200/150" } } })).toBe(
      "calculator(expression: 1200/150)",
    );
    expect(formatToolCall("ping", undefined)).toBe("ping()");
  });

  it("usa o primeiro campo de texto conhecido e trunca", () => {
    expect(summarizeStep({ payload: { model: "x", summary: "resumo" } })).toBe("resumo");
    expect(summarizeStep({ payload: { text: "a".repeat(300) } }, 10)).toHaveLength(10);
    expect(summarizeStep({ payload: { count: 3 } })).toBe("");
  });
});

describe("status e parâmetros", () => {
  it("reconhece status válidos e ativos", () => {
    expect(isRunStatus("running")).toBe(true);
    expect(isRunStatus("explodiu")).toBe(false);
    expect(isRunStatus(null)).toBe(false);
    expect(isActiveStatus("awaiting_approval")).toBe(true);
    expect(isActiveStatus("succeeded")).toBe(false);
    expect(isActiveStatus(undefined)).toBe(false);
  });

  it("traduz o limite atingido", () => {
    expect(limitLabel("iterations")).toBe("iterações");
    expect(limitLabel("outro")).toBe("outro");
  });

  it("lê página e id com segurança", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage("-1")).toBe(1);
    expect(parsePage(null)).toBe(1);
    expect(parseRunId("42")).toBe(42);
    expect(parseRunId("abc")).toBeUndefined();
    expect(parseRunId(undefined)).toBeUndefined();
  });
});
