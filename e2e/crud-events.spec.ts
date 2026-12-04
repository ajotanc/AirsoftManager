import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { quiet, uniq, pick, search, row, expectToast, confirmYes, pickToday, fillNumber, attachImage } from "./crud";

test("eventos: criar, editar e excluir", async ({ page }) => {
  // o app consulta um serviço externo de coordenadas ao salvar; nos testes ele é simulado
  await page.route("**/api/v1/airsoft/coordinates**", (route) =>
    route.fulfill({ json: { coords: "-12.8904,-38.3188" } }),
  );
  await loginAs(page, "admin");
  await page.goto("/management/events");
  const title = uniq("Missao");

  await page.getByRole("button", { name: "Novo" }).click();
  await page.getByLabel("Nome da Missão").fill(title);
  await page.locator(".ql-editor").fill("Briefing criado pelo teste E2E com texto suficiente.");
  await pickToday(page, "date");
  await page.locator("#startTime").fill("0800");
  await page.locator("#endTime").fill("1200");
  await fillNumber(page, "minimum_effective", "5");
  await pick(page, "Tipo de Missão", "Jogo");
  await page.keyboard.press("Escape");
  await pick(page, "Tipo de Regra", "RESCOM");
  await page.getByLabel("Nome do Local").fill("Arena E2E");
  await page.getByLabel("URL Google Maps").fill("https://maps.app.goo.gl/e2e");
  await attachImage(page);
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "salvo com sucesso");
  await search(page, title);
  await expect(row(page, title)).toBeVisible();

  await row(page, title).getByRole("button", { name: "Editar" }).click();
  const edited = title + " editada";
  await page.getByLabel("Nome da Missão").fill(edited);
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
