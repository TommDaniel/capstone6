import type { ReactNode } from "react";
import type { RunWithSteps } from "@colmeia/contracts";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { makeRun, makeRunWithSteps, makeStep } from "@/test/fixtures";
import { installMockEventSource, MockEventSource } from "@/test/eventSource";
import { createTestQueryClient } from "@/test/render";
import { runKeys } from "../api";
import { MAX_RECONNECTS, useRunStream } from "./useRunStream";

function setup(run: RunWithSteps = makeRunWithSteps({ status: "running", steps: [makeStep(1, "input", { text: "oi" })] })) {
  installMockEventSource();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(run), { status: 200 })));
  const client = createTestQueryClient();
  client.setQueryData(runKeys.detail(run.id), run);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const hook = renderHook(({ enabled }) => useRunStream(run.id, { enabled }), { wrapper, initialProps: { enabled: true } });
  const cached = () => client.getQueryData<RunWithSteps>(runKeys.detail(run.id));
  return { client, hook, cached };
}

describe("useRunStream", () => {
  afterEach(() => vi.useRealTimers());

  it("abre o SSE do run, fica 'live' e aplica o replay sem duplicar steps", () => {
    const { hook, cached } = setup();
    const source = MockEventSource.latest();
    expect(source.url).toBe("http://localhost:8080/api/runs/42/events");
    expect(hook.result.current).toBe("connecting");
    act(() => source.open());
    expect(hook.result.current).toBe("live");
    act(() => {
      source.emit("step", { type: "step", step: makeStep(1, "input", { text: "oi" }) }); // replay (já no GET)
      source.emit("step", { type: "step", step: makeStep(2, "llm_call", { iteration: 1, tokens_in: 10, tokens_out: 2, cost_usd: 0.001 }) });
      source.emit("step", { type: "step", step: makeStep(2, "llm_call", {}) }); // repetido
      source.emit("status", { run_id: 42, status: "awaiting_approval" });
    });
    expect(cached()?.steps.map((s) => s.seq)).toEqual([1, 2]);
    expect(cached()?.status).toBe("awaiting_approval");
  });

  it("fecha a conexão no done e aplica os números finais", () => {
    const { hook, cached } = setup();
    const source = MockEventSource.latest();
    act(() => source.open());
    act(() => source.emit("done", { type: "done", run: makeRun({ status: "succeeded", cost_usd: 0.5 }) }));
    expect(hook.result.current).toBe("closed");
    expect(source.readyState).toBe(MockEventSource.CLOSED);
    expect(cached()?.status).toBe("succeeded");
    expect(cached()?.cost_usd).toBe(0.5);
  });

  it("reconecta com espera e desiste para o polling depois de várias falhas", () => {
    vi.useFakeTimers();
    const { hook } = setup();
    for (let attempt = 1; attempt <= MAX_RECONNECTS; attempt += 1) {
      act(() => MockEventSource.latest().fail());
      expect(hook.result.current).toBe("reconnecting");
      act(() => vi.advanceTimersByTime(10_000));
    }
    expect(MockEventSource.instances).toHaveLength(MAX_RECONNECTS + 1);
    act(() => MockEventSource.latest().fail());
    expect(hook.result.current).toBe("fallback");
  });

  it("não conecta quando desabilitado (run terminado)", () => {
    installMockEventSource();
    const client = createTestQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useRunStream(42, { enabled: false }), { wrapper });
    expect(result.current).toBe("idle");
    expect(MockEventSource.instances).toHaveLength(0);
  });
});
