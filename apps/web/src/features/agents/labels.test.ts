import { isSensitiveTool, providerSummary } from "./labels";

describe("labels de agente", () => {
  it("marca create_ticket como tool sensível (HITL)", () => {
    expect(isSensitiveTool("create_ticket")).toBe(true);
    expect(isSensitiveTool("calculator")).toBe(false);
  });

  it("resume preferências de provedor", () => {
    expect(providerSummary({})).toBe("padrão do OpenRouter");
    expect(providerSummary({ order: ["groq", "together"], sort: "price", data_collection: "deny" })).toBe(
      "ordem: groq, together · prioriza menor preço · sem coleta de dados",
    );
  });
});
