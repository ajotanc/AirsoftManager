import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { loginAs } from "./session";
import { quiet, expectToast, confirmYes } from "./crud";

// Torneio 1x1 gratuito criado direto no banco, com 3 inscritos; o operador de teste é o 4º, o que fecha as chaves.
// Serial: cada etapa depende da anterior. O `sweep` do teardown apaga torneio, times, partidas e inscrições.
test.describe.configure({ mode: "serial" });

let path = "";

test.beforeAll(() => {
  const admin = JSON.parse(readFileSync("e2e/.auth/admin.json", "utf8")).userId as string;
  const out = execFileSync("node", ["scripts/dev-session.mjs", "seed-tournament", admin], { encoding: "utf8" });
  path = `/tournament/${JSON.parse(out).tournamentId}`;
});

test("operador: inscreve-se no torneio gratuito", async ({ page }) => {
  await loginAs(page, "operator");
  await page.goto(path);
  await page.getByRole("button", { name: "Inscrever-se Grátis" }).click();
  await expectToast(page, "Inscrição Confirmada");
  await expect(page.getByRole("button", { name: "Inscrever-se Grátis" })).toHaveCount(0);
});

/** Joga uma partida 1x1: abate do lado de cima, morte do lado de baixo, e dá a vitória ao de cima. */
async function playMatch(page: Page, index: number) {
  const card = page.locator(".match-card").nth(index);
  await expect(card.getByRole("button", { name: "Definir vencedor" }).first()).toBeVisible({ timeout: 20000 });

  const toggles = card.getByRole("button", { name: "Mostrar operadores" });
  await toggles.nth(0).click();
  await quiet(page);
  await card.getByRole("button", { name: "Registrar abate" }).click();
  await page.locator(".zone-torso").dispatchEvent("click"); // o centro da silhueta SVG pode cair fora do traçado
  await expectToast(page, "Estatística atualizada");

  await toggles.nth(1).click();
  await quiet(page);
  await card.getByRole("button", { name: "Registrar morte" }).click();
  await expectToast(page, "Estatística atualizada");

  await quiet(page);
  await card.getByRole("button", { name: "Definir vencedor" }).first().click();
  await expectToast(page, "Vencedor promovido");
}

test("admin: gera as chaves, joga as partidas e encerra o torneio", async ({ page }) => {
  test.setTimeout(240000);
  await loginAs(page, "admin");
  await page.goto(path);

  await page.getByRole("button", { name: "Gerar Times e Chaveamento" }).click({ timeout: 30000 });
  await expectToast(page, "Torneio iniciado");
  await expect(page.locator(".match-card")).toHaveCount(3, { timeout: 30000 });

  await playMatch(page, 0);
  await playMatch(page, 1);
  await playMatch(page, 2); // final

  await quiet(page);
  await page.getByRole("button", { name: "Encerrar Torneio" }).click();
  await confirmYes(page);
  await expectToast(page, "O campeão foi coroado");
});
