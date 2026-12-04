import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { quiet, uniq, pick, pickMany, search, row, expectToast, confirmYes, pickToday, fillNumber } from "./crud";

test.describe("fluxos de gestão", () => {
  test.beforeEach(async ({ page }) => loginAs(page, "admin"));

  test("cronogramas: criar, editar e excluir", async ({ page }) => {
    await page.goto("/management/schedules");
    const description = uniq("Pauta");

    await page.getByRole("button", { name: "Novo" }).click();
    // o cronograma exige ao menos 5 operadores: usa os operadores extras criados no setup
    await pickMany(page, "Operadores", [1, 2, 3, 4, 5].map((i) => `E2E${i}`));
    await pick(page, "Líder", "E2E1");
    await pick(page, "Situação", "Agendado");
    await pick(page, "Tipo", /./);
    await pickToday(page, "date");
    await page.getByLabel("Pauta").fill(description);
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "Cronograma salvo");
    const mine = row(page, "E2E1");
    await expect(mine).toBeVisible({ timeout: 20000 });

    await mine.getByRole("button", { name: "Editar" }).click();
    const edited = description + " ed";
    await page.getByLabel("Pauta").fill(edited);
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "Cronograma salvo");
    await expect(mine).toBeVisible({ timeout: 20000 });

    await mine.getByRole("button", { name: "Excluir" }).click();
    await quiet(page);
    await confirmYes(page);
    await expectToast(page, "Cronograma removido");
    await expect(mine).toHaveCount(0);
  });

  test("manutenções: criar, editar e excluir", async ({ page }) => {
    await page.goto("/management/armory/maintenance");
    const report = uniq("Relatorio");

    await page.getByRole("button", { name: "Nova" }).click();
    await pick(page, "Operador", "Teste");
    await pick(page, "Equipamento", "Réplica de teste");
    await pick(page, "Tipo de Manutenção", /./);
    await page.keyboard.press("Escape");
    await pickToday(page, "maintenance_at");
    await fillNumber(page, "fps", "340");
    await fillNumber(page, "joule", "1,40");
    await pick(page, "Status", /./);
    await page.getByLabel("Relatório Técnico").fill(report);
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "salvo com sucesso");
    await search(page, report);
    await expect(row(page, report)).toBeVisible();

    await row(page, report).getByRole("button", { name: "Editar" }).click();
    const edited = report + " ed";
    await page.getByLabel("Relatório Técnico").fill(edited);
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
});
