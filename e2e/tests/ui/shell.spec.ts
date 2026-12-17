import { expect, test } from "@playwright/test";
import { openPage } from "../../support/page";

/** O "esqueleto" do painel: status da API, tema, navegação e acessibilidade por teclado. */
test("selo mostra API on-line com o endereço da API", async ({ page }) => {
  await page.goto("/agentes");
  const status = page.getByRole("status").filter({ hasText: "API on-line" });
  await expect(status).toBeVisible();
  await expect(status).toHaveAccessibleName(/API on-line · http:\/\/localhost:8080/);
});

test("selo mostra API fora do ar quando a API não responde", async ({ page }) => {
  await page.route(/:8080\/api\/health/, (route) => route.abort("connectionrefused"));
  await page.goto("/agentes");
  await expect(page.getByRole("status").filter({ hasText: "API fora do ar" })).toBeVisible();
});

test("raiz redireciona para /agentes", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/agentes$/);
  await expect(page.getByRole("heading", { level: 1, name: "Agentes" })).toBeVisible();
});

test("alternar tema troca para claro e persiste depois do reload", async ({ page }) => {
  await openPage(page, "/agentes", "Agentes");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: "Mudar para tema claro" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Mudar para tema escuro" })).toBeVisible();

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Mudar para tema escuro" })).toBeVisible();

  await page.getByRole("button", { name: "Mudar para tema escuro" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("skip link é o primeiro Tab e leva o foco ao conteúdo", async ({ page }) => {
  await openPage(page, "/agentes", "Agentes");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();

  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("navegação principal leva a cada seção", async ({ page }) => {
  await openPage(page, "/agentes", "Agentes");
  const nav = page.getByRole("navigation", { name: "Principal" });

  const destinations = [
    { link: /^Runs/, url: /\/runs$/, heading: "Runs" },
    { link: /^Aprovações/, url: /\/aprovacoes$/, heading: "Aprovações" },
    { link: /^Conhecimento/, url: /\/conhecimento$/, heading: "Conhecimento" },
    { link: /^Agentes/, url: /\/agentes$/, heading: "Agentes" },
  ];
  for (const dest of destinations) {
    await nav.getByRole("link", { name: dest.link }).click();
    await expect(page).toHaveURL(dest.url);
    await expect(page.getByRole("heading", { level: 1, name: dest.heading })).toBeVisible();
  }
});

test("link ativo da navegação é marcado com aria-current", async ({ page }) => {
  await openPage(page, "/runs", "Runs");
  const nav = page.getByRole("navigation", { name: "Principal" });
  await expect(nav.getByRole("link", { name: /^Runs/ })).toHaveAttribute("aria-current", "page");
});
