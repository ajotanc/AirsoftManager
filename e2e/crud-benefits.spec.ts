import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { quiet, uniq, row, expectToast, confirmYes, pick } from "./crud";

test("benefícios: criar (recorrente), editar e excluir", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/finance/benefits");
  const reason = uniq("Benefício");

  await page.getByRole("button", { name: "Novo" }).click();
  await pick(page, "Operador", "E2E1");
  await page.getByRole("button", { name: "Meia", exact: true }).click();
  await page.getByRole("switch").click(); // recorrente: o campo do mês some
  await expect(page.getByLabel("Mês do benefício")).toHaveCount(0);
  await page.getByLabel("Motivo").fill(reason);
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salvo com sucesso");
  await expect(row(page, reason)).toBeVisible();

  await row(page, reason).getByRole("button", { name: "Editar" }).click();
  await page.getByRole("button", { name: "Isento", exact: true }).click();
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salvo com sucesso");
  await expect(row(page, reason)).toContainText("Isento");

  await row(page, reason).getByRole("button", { name: "Excluir" }).click();
  await quiet(page);
  await confirmYes(page);
  await expectToast(page, "excluído com sucesso");
  await expect(row(page, reason)).toHaveCount(0);
});

test("benefícios: sem recorrência o mês é obrigatório", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/finance/benefits");

  await page.getByRole("button", { name: "Novo" }).click();
  await pick(page, "Operador", "E2E1");
  await page.getByRole("button", { name: "Isento", exact: true }).click();
  // sem mês e sem recorrência: a validação do formulário barra antes de chamar a função
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Escolha o mês do benefício")).toBeVisible();
});
