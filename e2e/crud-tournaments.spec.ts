import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { quiet, uniq, pick, search, row, expectToast, confirmYes, pickToday, fillNumber } from "./crud";

test("torneios: criar, editar e excluir", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/tournaments");
  const name = uniq("Torneio");

  await page.getByRole("button", { name: "Novo" }).click();
  await page.getByLabel("Nome do Torneio").fill(name);
  await page.getByLabel("Descrição").fill("Torneio criado pelo teste E2E");
  await pick(page, "Situação", /./);
  await pick(page, "Tipo", "Eliminatória");
  await pickToday(page, "date");
  await fillNumber(page, "mode", "2");
  await pick(page, "Classe Permitida", "Livre");
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salvo");
  await search(page, name);
  await expect(row(page, name)).toBeVisible();

  await row(page, name).getByRole("button", { name: "Editar" }).click();
  const edited = name + " editado";
  await page.getByLabel("Nome do Torneio").fill(edited);
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salvo");
  await search(page, edited);
  await expect(row(page, edited)).toBeVisible();

  await row(page, edited).getByRole("button", { name: "Excluir" }).click();
  await quiet(page);
  await confirmYes(page);
  await expectToast(page, "exclu");
  await expect(row(page, edited)).toHaveCount(0);
});
