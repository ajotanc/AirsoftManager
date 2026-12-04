import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { quiet, uniq, row, expectToast, confirmYes, pickToday, fillNumber, attachImage } from "./crud";

test("metas: criar, editar e excluir", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/finance/goals");
  const title = uniq("Meta");

  await page.getByRole("button", { name: "Nova" }).click();
  await page.getByLabel("Título").fill(title);
  await page.getByLabel("Descrição").fill("Meta criada pelo teste E2E");
  await pickToday(page, "deadline");
  await fillNumber(page, "target_amount", "100");
  await attachImage(page);
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salvo com sucesso");
  await expect(row(page, title)).toBeVisible();

  await row(page, title).getByRole("button", { name: "Editar" }).click();
  const edited = title + " editada";
  await page.getByLabel("Título").fill(edited);
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salvo com sucesso");
  await expect(row(page, edited)).toBeVisible();

  await row(page, edited).getByRole("button", { name: "Excluir" }).click();
  await quiet(page);
  await confirmYes(page);
  await expectToast(page, "excluída com sucesso");
  await expect(row(page, edited)).toHaveCount(0);
});
