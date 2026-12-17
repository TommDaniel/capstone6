import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright da Colmeia.
 *
 * Por quê sem `webServer`: os testes rodam contra a stack REAL em Docker (db + api + web), do mesmo
 * jeito que o professor vai rodar (`docker compose up -d --build`). Subir a stack é pré-requisito,
 * documentado em e2e/README.md. Assim o E2E prova a integração de verdade (nginx + API Rust + Postgres).
 *
 * Projetos:
 *  - `api`: só HTTP (fixture `request`), roda uma vez, sem navegador.
 *  - `desktop` (Chromium 1440x900) e `mobile` (Pixel 7): as mesmas suítes de UI, visual e a11y.
 */
const WEB_URL = process.env.WEB_URL ?? "http://localhost:3000";
const API_URL = process.env.API_URL ?? "http://localhost:8080";
const UI_SUITES = ["**/tests/ui/**", "**/tests/visual/**", "**/tests/a11y/**"];

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  outputDir: "test-results",
  expect: {
    timeout: 10_000,
    // Regressão visual: tolera só ruído de antialiasing; diferenças reais de layout/cor quebram.
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled", caret: "hide", scale: "css" },
  },
  use: {
    baseURL: WEB_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    colorScheme: "dark",
  },
  projects: [
    {
      name: "api",
      testMatch: "**/tests/api/**/*.spec.ts",
      use: { baseURL: API_URL },
    },
    {
      name: "desktop",
      testMatch: UI_SUITES,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      testMatch: UI_SUITES,
      use: { ...devices["Pixel 7"] },
    },
  ],
});
