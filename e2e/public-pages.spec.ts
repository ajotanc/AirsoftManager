import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { loginAs } from "./session";
import { rows } from "./api";

const userId = (role: string) => JSON.parse(readFileSync(`e2e/.auth/${role}.json`, "utf8")).userId as string;

test("ficha do operador (QR do registro tático): exige login e mostra os dados ao admin", async ({ page, browser }) => {
  // dados pessoais e médicos: sem sessão, vai para o login
  await page.goto(`/verify/operator/${userId("operator")}`);
  await page.waitForURL(/\/login$/, { timeout: 20000 });

  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  const errors: string[] = [];
  admin.on("pageerror", (e) => errors.push(e.message));
  await loginAs(admin, "admin");
  await admin.goto(`/verify/operator/${userId("operator")}`);
  await expect(admin.getByText("Contato de Emergência")).toBeVisible({ timeout: 20000 });
  await expect(admin.getByText("Teste Dev")).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

test("verificação pública do armamento mostra a arma sem login", async ({ page }) => {
  const [weapon] = await rows("arsenals", "operator", userId("operator"));
  expect(weapon, "o operador de teste tem um arsenal semeado").toBeTruthy();
  await page.goto(`/verify/weapon/${weapon!.$id}`);
  await expect(page.locator("body")).toContainText("Réplica de teste", { timeout: 20000 });
});

test("página do operador e mensagem de aniversário abrem logado", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await loginAs(page, "admin");
  await page.goto(`/happy-birthday/${userId("operator")}`);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("body")).toContainText(/Teste|Parab/i, { timeout: 20000 });
  expect(errors).toEqual([]);
});

test("rota inexistente volta para a página inicial", async ({ page }) => {
  await page.goto("/nao-existe-mesmo");
  await expect(page).toHaveURL(/\/$/);
});
