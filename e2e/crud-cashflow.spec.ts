import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { quiet, uniq, pick, search, row, expectToast, confirmYes, pickToday, fillNumber, attachImage } from "./crud";

test("fluxo de caixa: criar, editar e excluir", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/finance/cashflow");
  const description = uniq("Lancamento");

  await page.getByRole("button", { name: "Nova" }).click();
  await page.getByLabel("Descrição").fill(description);
  await pickToday(page, "date");
  await fillNumber(page, "amount", "12,34");
  await pick(page, "Tipo de Transação", "Entrada");
  await pick(page, "Categoria", "Vendas");
  await attachImage(page);
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salv");
  await search(page, description);
  await expect(row(page, description)).toBeVisible();

  await row(page, description).getByRole("button", { name: "Editar" }).click();
  const edited = description + " editado";
  await page.getByLabel("Descrição").fill(edited);
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salv");
  await search(page, edited);
  await expect(row(page, edited)).toBeVisible();

  await row(page, edited).getByRole("button", { name: "Excluir" }).click();
  await quiet(page);
  await confirmYes(page);
  await expectToast(page, "exclu");
  await expect(row(page, edited)).toHaveCount(0);
});
