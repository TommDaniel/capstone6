import { formatCost, formatDuration, formatRelative, formatTokens, runDurationMs, splitModelId, truncate } from "./format";

describe("format", () => {
  it("formata custo com casas suficientes para frações de centavo", () => {
    expect(formatCost(0)).toBe("US$ 0");
    expect(formatCost(0.00001)).toBe("< US$ 0,0001");
    expect(formatCost(0.00187)).toBe("US$ 0,0019");
    expect(formatCost(12.5)).toBe("US$ 12,50");
  });

  it("formata duração em ms, s e min", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(340)).toBe("340 ms");
    expect(formatDuration(1250)).toBe("1,3 s");
    expect(formatDuration(125_000)).toBe("2 min 5 s");
  });

  it("calcula duração do run só quando começou e terminou", () => {
    expect(runDurationMs(null, "2026-01-01T00:00:01Z")).toBeNull();
    expect(runDurationMs("2026-01-01T00:00:00Z", "2026-01-01T00:00:08Z")).toBe(8000);
  });

  it("compacta tokens grandes", () => {
    expect(formatTokens(950)).toBe("950");
    expect(formatTokens(12_400)).toMatch(/12,4\s?mil/);
  });

  it("formata tempo relativo em português", () => {
    const now = new Date("2026-12-17T12:00:00Z");
    expect(formatRelative("2026-12-17T11:57:00Z", now)).toBe("há 3 minutos");
    expect(formatRelative("2026-12-16T12:00:00Z", now)).toBe("ontem");
  });

  it("trunca com reticências e separa provedor do modelo", () => {
    expect(truncate("abcdef", 10)).toBe("abcdef");
    expect(truncate("abcdefghij", 5)).toBe("abcd…");
    expect(splitModelId("openai/gpt-4o-mini")).toEqual({ provider: "openai", name: "gpt-4o-mini" });
    expect(splitModelId("~typesafe/jev-latest").provider).toBe("~typesafe");
    expect(splitModelId("local")).toEqual({ provider: "", name: "local" });
  });
});
