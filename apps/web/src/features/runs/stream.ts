import type { Run, RunEvent, RunStep, RunWithSteps } from "@colmeia/contracts";
import { isRunStatus } from "./status";

/**
 * Regras puras do "run ao vivo" (SSE, ADR 0006). Ficam fora do hook para serem testadas sem
 * EventSource: o hook só liga o fio, quem decide como o run muda é esta função.
 */

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJson(data: string): unknown {
  try {
    return JSON.parse(data) as unknown;
  } catch {
    return null;
  }
}

function isStep(value: unknown): value is RunStep {
  return isObject(value) && typeof value.seq === "number" && typeof value.kind === "string" && isObject(value.payload);
}

function isRun(value: unknown): value is Run {
  return isObject(value) && typeof value.id === "number" && typeof value.status === "string";
}

/** Aceita o `data:` como o `RunEvent` inteiro (`{type, step}`) ou só o conteúdo (`{seq, kind…}`). */
function unwrap(value: JsonObject, key: "step" | "run"): unknown {
  return isObject(value[key]) ? value[key] : value;
}

/** Converte um evento SSE (`event:` + `data:`) num `RunEvent` do contrato. Lixo vira `null`. */
export function toRunEvent(type: string, data: string): RunEvent | null {
  const value = parseJson(data);
  if (!isObject(value)) return null;
  if (type === "step") {
    const step = unwrap(value, "step");
    return isStep(step) ? { type, step } : null;
  }
  if (type === "status") {
    const status = typeof value.status === "string" ? value.status : null;
    return isRunStatus(status) ? { type, run_id: Number(value.run_id), status } : null;
  }
  if (type === "done") {
    const run = unwrap(value, "run");
    return isRun(run) ? { type, run } : null;
  }
  return null;
}

function numberField(payload: JsonObject, key: string): number {
  const value = payload[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * Um `llm_call` novo já move o cabeçalho (iterações, tokens, custo) antes do `done` chegar.
 * Um `routing` soma só o custo da decisão (JEV/LLM): não é iteração do loop.
 */
function withLlmTotals(run: RunWithSteps, step: RunStep): RunWithSteps {
  const { payload } = step;
  if (step.kind === "routing") return { ...run, cost_usd: run.cost_usd + numberField(payload, "cost_usd") };
  if (step.kind !== "llm_call") return run;
  return {
    ...run,
    iterations: Math.max(run.iterations, numberField(payload, "iteration")),
    tokens_in: run.tokens_in + numberField(payload, "tokens_in"),
    tokens_out: run.tokens_out + numberField(payload, "tokens_out"),
    cost_usd: run.cost_usd + numberField(payload, "cost_usd"),
  };
}

/**
 * Junta um step ao run. O ledger é só de inserção e `seq` é único por run, então `seq` repetido
 * (replay ao reconectar, ou o step que já veio no GET) é ignorado: a função é idempotente.
 */
export function mergeStep(run: RunWithSteps, step: RunStep): RunWithSteps {
  if (run.steps.some((existing) => existing.seq === step.seq)) return run;
  const steps = [...run.steps, step].sort((a, b) => a.seq - b.seq);
  return withLlmTotals({ ...run, steps }, step);
}

/** Aplica um evento ao run em cache. `done` traz os números finais oficiais do servidor. */
export function applyRunEvent(run: RunWithSteps, event: RunEvent): RunWithSteps {
  switch (event.type) {
    case "step":
      return mergeStep(run, event.step);
    case "status":
      return run.status === event.status ? run : { ...run, status: event.status };
    case "done":
      return { ...run, ...event.run, steps: run.steps, children: run.children };
  }
}

export function lastSeq(run: Pick<RunWithSteps, "steps"> | undefined): number {
  return run?.steps.reduce((max, step) => Math.max(max, step.seq), 0) ?? 0;
}
