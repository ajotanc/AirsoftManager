import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { pickFuture, quiet, uniq, pick, pickMany, search, row, expectToast, confirmYes, pickToday, fillNumber, attachImage } from "./crud";

test("evento: admin cria, operador confirma e cancela presença, admin exclui", async ({ page, browser }) => {
  // o app consulta um serviço externo de coordenadas ao salvar; nos testes ele é simulado
  await page.route("**/api/v1/airsoft/coordinates**", (route) => route.fulfill({ json: { coords: "-12.8904,-38.3188" } }));
  await loginAs(page, "admin");
  await page.goto("/management/events");
  const title = uniq("Missao");

  await page.getByRole("button", { name: "Novo" }).click();
  await page.getByLabel("Nome da Missão").fill(title);
  await page.locator(".ql-editor").fill("Briefing criado pelo teste E2E com texto suficiente.");
  // data futura: a confirmação de presença fecha quando o prazo da missão passa
  await pickFuture(page, "date", 2);
  await page.locator("#startTime").fill("0800");
  await page.locator("#endTime").fill("2359");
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

  // descobre o id pela tela de detalhes
  await row(page, title).getByRole("button", { name: "Detalhes" }).click();
  await page.waitForURL(/\/events\//);
  const path = new URL(page.url()).pathname;

  // operador abre a missão, confirma e cancela a presença
  const ctx = await browser.newContext();
  const op = await ctx.newPage();
  await loginAs(op, "operator");
  await op.goto(path);
  await expect(op.getByRole("button", { name: "Confirmar Presença" })).toBeVisible({ timeout: 20000 });
  await op.getByRole("button", { name: "Confirmar Presença" }).click();
  // depois de confirmar, o app oferece adicionar o evento à agenda
  await op.getByRole("button", { name: "Não" }).click();
  await expect(op.getByRole("button", { name: "Cancelar Presença" })).toBeVisible({ timeout: 20000 });
  await op.getByRole("button", { name: "Cancelar Presença" }).click();
  await expect(op.getByRole("button", { name: "Confirmar Presença" })).toBeVisible({ timeout: 20000 });
  await ctx.close();

  // admin exclui a missão
  await page.goto("/management/events");
  await search(page, title);
  await row(page, title).getByRole("button", { name: "Excluir" }).click();
  await quiet(page);
  await confirmYes(page);
  await expectToast(page, "excluído com sucesso");
});
