import { makeAgent, modelCatalog } from "@/test/fixtures";
import { nth } from "@/test/render";
import {
  ALL_EFFORTS,
  agentToInput,
  cleanProviderPrefs,
  diffAgent,
  effortsFor,
  emptyAgentInput,
  filterModels,
  JEV_ROUTER_ID,
  reconcileEffort,
  serverFieldErrors,
  sortModels,
  validateAgent,
} from "./form";

describe("formulário de agente: regras puras", () => {
  it("valida nome, instruções, iterações (1–12), tools (≤8) e cadeia para si mesmo", () => {
    const errors = validateAgent({ ...emptyAgentInput(), max_iterations: 13, tools: Array.from({ length: 9 }, (_, i) => `t${i}`), chain_to: "eu" }, "eu");
    expect(Object.keys(errors).sort()).toEqual(["chain_to", "instructions", "max_iterations", "name", "tools"]);
    expect(validateAgent({ ...emptyAgentInput(), name: "Ok", instructions: "faça", max_iterations: 1 })).toEqual({});
    expect(validateAgent({ ...emptyAgentInput(), name: "Ok", instructions: "faça", max_iterations: Number.NaN }).max_iterations).toBeDefined();
  });

  it("diff só devolve o que mudou (PUT parcial)", () => {
    const original = agentToInput(makeAgent());
    expect(diffAgent(original, original)).toEqual({});
    expect(diffAgent(original, { ...original, model: "x/y", provider_prefs: { sort: "price" } })).toEqual({ model: "x/y", provider_prefs: { sort: "price" } });
  });

  it("effort filtrado pelo modelo; null = todos; troca reconcilia", () => {
    expect(effortsFor(nth(modelCatalog, 0))).toEqual(["low", "medium", "high"]);
    expect(effortsFor(nth(modelCatalog, 1))).toEqual(ALL_EFFORTS);
    expect(effortsFor(undefined)).toEqual(ALL_EFFORTS);
    expect(reconcileEffort("medium", ["low", "medium"])).toBe("medium");
    expect(reconcileEffort("xhigh", ["none", "high"])).toBe("high");
  });

  it("erros do 422 agrupam pelo campo raiz", () => {
    expect(serverFieldErrors({ "provider_prefs.sort": ["inválido"], "tools.2": ["desconhecida"], name: ["curto"] })).toEqual({
      provider_prefs: ["inválido"],
      tools: ["desconhecida"],
      name: ["curto"],
    });
    expect(serverFieldErrors(undefined)).toEqual({});
  });

  it("limpa prefs vazias e ordena o catálogo com o JEV Router primeiro", () => {
    expect(cleanProviderPrefs({ order: [], ignore: ["azure"], sort: undefined, allow_fallbacks: false })).toEqual({ ignore: ["azure"], allow_fallbacks: false });
    expect(nth(sortModels(modelCatalog), 0).id).toBe(JEV_ROUTER_ID);
    expect(filterModels(modelCatalog, "DEEP").map((m) => m.id)).toEqual(["deepseek/deepseek-v4.1-flash"]);
  });
});
