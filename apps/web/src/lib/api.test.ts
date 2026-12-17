import { ApiError, apiGet, buildUrl, pingApi } from "./api";
import { mockFetch } from "@/test/render";

describe("cliente HTTP", () => {
  it("monta a URL ignorando filtros vazios", () => {
    expect(buildUrl("/api/runs", { status: "failed", agent: undefined, page: 2, q: "" })).toBe(
      "http://localhost:8080/api/runs?status=failed&page=2",
    );
  });

  it("devolve o JSON tipado quando a API responde 2xx", async () => {
    mockFetch(() => ({ body: [{ slug: "maestro" }] }));
    await expect(apiGet<{ slug: string }[]>("/api/agents")).resolves.toEqual([{ slug: "maestro" }]);
  });

  it("transforma 422 em ApiError com a mensagem e os erros do backend", async () => {
    mockFetch(() => ({ status: 422, body: { message: "Dados inválidos", errors: { name: ["obrigatório"] } } }));
    const error = await apiGet("/api/agents").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, message: "Dados inválidos", errors: { name: ["obrigatório"] } });
  });

  it("usa mensagem padrão quando o corpo do erro não é JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 404 })));
    const error = (await apiGet("/api/agents/x").catch((e: unknown) => e)) as ApiError;
    expect(error.isNotFound).toBe(true);
    expect(error.message).toBe("Não encontramos o que você procurou.");
  });

  it("falha de rede vira ApiError com status 0", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const error = (await apiGet("/api/agents").catch((e: unknown) => e)) as ApiError;
    expect(error.isOffline).toBe(true);
    expect(error.message).toMatch(/porta 8080/);
  });

  it("ping em /api/health responde true/false sem lançar", async () => {
    mockFetch(() => undefined);
    await expect(pingApi()).resolves.toBe(true);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    await expect(pingApi()).resolves.toBe(false);
  });
});

