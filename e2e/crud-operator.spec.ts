import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { quiet, uniq, pick, search, row, expectToast, confirmYes, fillNumber } from "./crud";

test.describe("fluxos do operador", () => {
  test.beforeEach(async ({ page }) => loginAs(page, "operator"));

  test("veículos: criar, editar e excluir", async ({ page }) => {
    await page.goto("/vehicles");
    const model = uniq("Modelo");

    await page.getByRole("button", { name: "Novo" }).click();
    await pick(page, "Tipo de Veículo", "Carro");
    await page.getByLabel("Marca").fill("Marca E2E");
    await page.getByLabel("Modelo").fill(model);
    await fillNumber(page, "total_seats", "4");
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "salvo com sucesso");
    await search(page, model);
    await expect(row(page, model)).toBeVisible();

    await row(page, model).getByRole("button", { name: "Editar" }).click();
    const edited = model + " ed";
    await page.getByLabel("Modelo").fill(edited);
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "salvo com sucesso");
    await search(page, edited);
    await expect(row(page, edited)).toBeVisible();

    await row(page, edited).getByRole("button", { name: "Excluir" }).click();
    await quiet(page);
    await confirmYes(page);
    await expectToast(page, "excluído com sucesso");
    await expect(row(page, edited)).toHaveCount(0);
  });

  test("arsenal: criar, editar, ver QR code e excluir", async ({ page }) => {
    await page.goto("/arsenal");
    const name = uniq("Arma");

    await page.getByRole("button", { name: "Novo" }).click();
    await page.getByLabel("Nome", { exact: true }).fill(name);
    await pick(page, "Tipo de Arma", /./);
    await pick(page, "Categoria", /./);
    await fillNumber(page, "fps", "350");
    await fillNumber(page, "joule", "1,50");
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "Arma salva com sucesso");
    await expect(row(page, name)).toBeVisible();

    await row(page, name).getByRole("button", { name: "Editar" }).click();
    const edited = name + " ed";
    await page.getByLabel("Nome", { exact: true }).fill(edited);
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "Arma salva com sucesso");
    await expect(row(page, edited)).toBeVisible();

    await row(page, edited).getByRole("button", { name: "QRCode" }).click();
    await expect(page.getByRole("dialog", { name: "Etiqueta de Patrimônio" })).toBeVisible();
    await page.keyboard.press("Escape");

    await row(page, edited).getByRole("button", { name: "Manutenções" }).click();
    await expect(page.getByRole("dialog", { name: "Histórico de Manutenções" })).toBeVisible();
    await page.keyboard.press("Escape");

    await row(page, edited).getByRole("button", { name: "Excluir" }).click();
    await quiet(page);
    await confirmYes(page);
    await expectToast(page, "Arma excluída com sucesso");
    await expect(row(page, edited)).toHaveCount(0);
  });

  test("loadout: criar, editar e excluir", async ({ page }) => {
    await page.goto("/loadout");

    await page.getByRole("button", { name: "Novo" }).click();
    await pick(page, "Uniformes", /./);
    const chosen = (await page.getByRole("combobox", { name: "Uniformes" }).innerText()).trim();
    await page.getByRole("dialog").getByRole("img", { name: "helmet" }).click();
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "Loadout salvo com sucesso");
    await expect(row(page, chosen)).toBeVisible();

    await row(page, chosen).getByRole("button", { name: "Editar" }).click();
    await page.getByRole("dialog").getByRole("img", { name: "headset" }).click();
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "Loadout salvo com sucesso");

    await row(page, chosen).getByRole("button", { name: "Excluir" }).click();
    await quiet(page);
    await confirmYes(page);
    await expectToast(page, "Uniforme excluído com sucesso");
    await expect(row(page, chosen)).toHaveCount(0);
  });
});
