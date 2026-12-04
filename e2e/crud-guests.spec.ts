import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { quiet, uniq, pick, search, row, expectToast, confirmYes } from "./crud";

test("convidados: criar, editar e excluir", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/guests");
  const name = uniq("Convidado");

  // criar
  await page.getByRole("button", { name: "Novo" }).click();
  await pick(page, "Quem Convidou?", "Teste");
  await page.getByLabel("Nome do Convidado").fill(name);
  await page.getByLabel("Codinome").fill("E2E");
  await page.getByRole("dialog").getByLabel("Telefone / Whatsapp", { exact: true }).fill("71999990000");
  await pick(page, "Equipe", /./);
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salvo com sucesso");
  await search(page, name);
  await expect(row(page, name)).toBeVisible();

  // editar
  await row(page, name).getByRole("button", { name: "Editar" }).click();
  const edited = name + " editado";
  await page.getByLabel("Nome do Convidado").fill(edited);
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salvo com sucesso");
  await search(page, edited);
  await expect(row(page, edited)).toBeVisible();

  // excluir
  await row(page, edited).getByRole("button", { name: "Excluir" }).click();
  await quiet(page);
  await confirmYes(page);
  await expectToast(page, "excluído com sucesso");
  await expect(row(page, edited)).toHaveCount(0);
});
