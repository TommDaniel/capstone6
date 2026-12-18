import { makeRunWithSteps, makeStep, makeRun, typedSteps } from "@/test/fixtures";
import { applyRunEvent, lastSeq, mergeStep, toRunEvent } from "./stream";

describe("toRunEvent", () => {
  it("aceita o RunEvent inteiro ou só o conteúdo no data:", () => {
    const step = makeStep(7, "output", { summary: "fim", text: "ok" });
    expect(toRunEvent("step", JSON.stringify({ type: "step", step }))).toEqual({ type: "step", step });
    expect(toRunEvent("step", JSON.stringify(step))).toEqual({ type: "step", step });
    expect(toRunEvent("status", JSON.stringify({ run_id: 42, status: "running" }))).toEqual({ type: "status", run_id: 42, status: "running" });
    const run = makeRun({ status: "succeeded" });
    expect(toRunEvent("done", JSON.stringify({ type: "done", run }))).toEqual({ type: "done", run });
  });

  it("ignora lixo, status desconhecido e tipos fora do contrato", () => {
    expect(toRunEvent("step", "não é json")).toBeNull();
    expect(toRunEvent("step", JSON.stringify({ seq: "x" }))).toBeNull();
    expect(toRunEvent("status", JSON.stringify({ status: "explodiu" }))).toBeNull();
    expect(toRunEvent("ping", "{}")).toBeNull();
  });
});

describe("mergeStep / applyRunEvent", () => {
  it("descarta seq repetido (replay do ledger é idempotente)", () => {
    const run = makeRunWithSteps();
    const again = mergeStep(run, makeStep(3, "llm_call", {}));
    expect(again).toBe(run);
    const next = mergeStep(run, makeStep(7, "output", { text: "fim" }));
    expect(next.steps.map((s) => s.seq)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(lastSeq(next)).toBe(7);
  });

  it("mantém ordem por seq mesmo chegando fora de ordem", () => {
    const run = makeRunWithSteps({ steps: [] });
    const merged = [makeStep(2, "llm_call"), makeStep(1, "input")].reduce(mergeStep, run);
    expect(merged.steps.map((s) => s.seq)).toEqual([1, 2]);
  });

  it("llm_call novo soma tokens/custo e avança as iterações", () => {
    const run = makeRunWithSteps({ steps: [], iterations: 0, tokens_in: 0, tokens_out: 0, cost_usd: 0 });
    const next = mergeStep(run, typedSteps.llm);
    expect(next).toMatchObject({ iterations: 1, tokens_in: 420, tokens_out: 18, cost_usd: 0.000025 });
  });

  it("routing soma o custo da decisão do JEV sem contar iteração", () => {
    const run = makeRunWithSteps({ steps: [], iterations: 1, tokens_in: 10, tokens_out: 2, cost_usd: 0.00001 });
    const next = mergeStep(run, typedSteps.routing);
    expect(next).toMatchObject({ iterations: 1, tokens_in: 10, tokens_out: 2 });
    expect(next.cost_usd).toBeCloseTo(0.000017, 12);
  });

  it("status troca o status; done traz números finais e preserva steps e filhos", () => {
    const run = makeRunWithSteps({ status: "running" });
    expect(applyRunEvent(run, { type: "status", run_id: 42, status: "awaiting_approval" }).status).toBe("awaiting_approval");
    const done = applyRunEvent(run, { type: "done", run: makeRun({ status: "succeeded", tokens_in: 9999 }) });
    expect(done.status).toBe("succeeded");
    expect(done.tokens_in).toBe(9999);
    expect(done.steps).toBe(run.steps);
    expect(done.children).toBe(run.children);
  });
});
