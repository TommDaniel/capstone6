import { expect, test } from "@playwright/test";
import { WEB_ORIGIN } from "../../support/api";

/**
 * O front (porta 3000) e a API (porta 8080) são origens diferentes: sem CORS certo o navegador
 * bloqueia tudo. Este teste prova a regra de portas do enunciado e a configuração de CORS.
 */
test.describe("health e CORS", () => {
  test("GET /api/health responde 200 com status ok", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  test("libera CORS para o painel em :3000", async ({ request }) => {
    const res = await request.get("/api/health", { headers: { Origin: WEB_ORIGIN } });
    expect(res.headers()["access-control-allow-origin"]).toBe(WEB_ORIGIN);
  });

  test("preflight de POST com JSON é aceito para o painel", async ({ request }) => {
    const res = await request.fetch("/api/agents", {
      method: "OPTIONS",
      headers: {
        Origin: WEB_ORIGIN,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    expect(res.status()).toBeLessThan(300);
    expect(res.headers()["access-control-allow-origin"]).toBe(WEB_ORIGIN);
    expect(res.headers()["access-control-allow-methods"]).toContain("POST");
  });

  test("não libera CORS para origem estranha", async ({ request }) => {
    const res = await request.get("/api/health", { headers: { Origin: "http://evil.example" } });
    expect(res.headers()["access-control-allow-origin"]).toBeUndefined();
  });
});
