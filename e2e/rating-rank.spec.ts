import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { loginAs } from "./session";
import { setRating } from "./api";

const operatorId = () => JSON.parse(readFileSync("e2e/.auth/operator.json", "utf8")).userId as string;

// Graduação por estrelas: aparece no painel e no perfil com o nome do nível; 0 ou vazio é Novato.
const ranks = [
  { stars: 1, label: "Recruta", aria: "1 estrela: Recruta" },
  { stars: 2, label: "Oficial Êxodo", aria: "2 estrelas: Oficial Êxodo" },
  { stars: 3, label: "Especialista", aria: "3 estrelas: Especialista" },
  { stars: 4, label: "Veterano", aria: "4 estrelas: Veterano" },
  { stars: 5, label: "Comando", aria: "5 estrelas: Comando" },
];

test.describe.configure({ mode: "serial" });

for (const [name, rating] of [["0 estrelas", 0], ["sem nota (vazio)", null]] as const) {
  test(`${name} é Novato, com as 5 estrelas vazias, no painel e no perfil`, async ({ page }) => {
    await setRating(operatorId(), rating);
    await loginAs(page, "operator");
    for (const path of ["/dashboard", "/profile"]) {
      await page.goto(path);
      const rank = page.getByRole("img", { name: "Novato: sem estrelas" });
      await expect(rank, path).toBeVisible({ timeout: 20000 });
      await expect(rank.locator(".ri-star-line")).toHaveCount(5);
      await expect(rank.locator(".ri-star-fill")).toHaveCount(0);
    }
  });
}

for (const { stars, label, aria } of ranks) {
  test(`${stars} ${stars === 1 ? "estrela" : "estrelas"}: ${label} no painel e no perfil`, async ({ page }) => {
    await setRating(operatorId(), stars);
    await loginAs(page, "operator");

    for (const path of ["/dashboard", "/profile"]) {
      await page.goto(path);
      const rank = page.getByRole("img", { name: aria });
      await expect(rank, `${path}: ${aria}`).toBeVisible({ timeout: 20000 });
      await expect(rank.locator(".ri-star-fill")).toHaveCount(stars);
      await expect(rank.locator(".ri-star-line")).toHaveCount(5 - stars);
    }
  });
}

test("lista de operadores (gestão): a coluna Graduação mostra o nível junto das estrelas", async ({ page }) => {
  await setRating(operatorId(), 4);
  await loginAs(page, "admin");
  await page.goto("/management/operators");
  // todos os operadores aparecem: sem estrelas é Novato; E2E1 (sem estrelas) e o operador de teste (4 estrelas) estão na lista
  await expect(page.getByRole("row").filter({ hasText: "E2E1" }).getByText("Novato")).toBeVisible({ timeout: 30000 });
  await page.getByRole("textbox", { name: "Procurar" }).fill("Teste");
  await expect(page.getByRole("row").filter({ hasText: "Veterano" }).first()).toBeVisible({ timeout: 20000 });
});
