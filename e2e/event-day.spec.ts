import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { loginAs } from "./session";
import { quiet, expectToast, confirmYes, fillNumber, pick } from "./crud";
import { progressOf } from "./api";

// Evento que já começou hoje, criado direto no banco (o fluxo de criação pela tela já é testado em crud-events).
// Os testes rodam em ordem porque cada etapa depende da anterior; o `sweep` do teardown apaga tudo no fim.
test.describe.configure({ mode: "serial" });

let eventPath = "";

test.beforeAll(() => {
  const id = (role: string) => JSON.parse(readFileSync(`e2e/.auth/${role}.json`, "utf8")).userId as string;
  const out = execFileSync("node", ["scripts/dev-session.mjs", "seed-event", id("admin"), id("operator")], { encoding: "utf8" });
  eventPath = `/events/${JSON.parse(out).eventId}`;
});

const open = async (page: Page, role: "admin" | "operator") => {
  await loginAs(page, role);
  await page.goto(eventPath);
  await expect(page.getByText("Lista de Operadores")).toBeVisible({ timeout: 20000 });
};

test("operador: cria, edita e exclui uma carona", async ({ page }) => {
  await open(page, "operator");

  await page.getByRole("button", { name: "Adicionar Carona" }).click();
  await pick(page, "Veículo", "Carro");
  await page.getByLabel("Saída", { exact: true }).fill("Praça central");
  await page.locator("#departure_time").fill("0700");
  await fillNumber(page, "available_seats", "3");
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "Carona salva com sucesso");
  await expect(page.getByText("Praça central")).toBeVisible();

  await page.getByRole("button", { name: "Editar" }).first().click();
  await page.getByLabel("Saída", { exact: true }).fill("Posto de gasolina");
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "Carona salva com sucesso");
  await expect(page.getByText("Posto de gasolina")).toBeVisible();

  await quiet(page);
  await page.getByRole("button", { name: "Excluir" }).first().click();
  await confirmYes(page);
  await expectToast(page, "excluído com sucesso");
  await expect(page.getByText("Posto de gasolina")).toHaveCount(0);
});

test("admin: check-in manual, convidado e finalização", async ({ page }) => {
  await open(page, "admin");

  // check-in manual: sobra um operador sem check-in e o XP do tipo do evento (Jogo = 100) é dado pelo servidor, uma vez só
  const ids = ["admin", "operator"].map((role) => JSON.parse(readFileSync(`e2e/.auth/${role}.json`, "utf8")).userId as string);
  const totalXp = async () => (await Promise.all(ids.map(progressOf))).reduce((sum, p) => sum + p.xp, 0);
  const xpBefore = await totalXp();
  const manual = page.getByRole("button", { name: "Realizar Check-in Manualmente" });
  await expect(manual).toHaveCount(2);
  await manual.first().click();
  await expect(manual).toHaveCount(1, { timeout: 20000 });
  await expect.poll(totalXp, { timeout: 30000, message: "XP do check-in gravado pelo servidor" }).toBeGreaterThanOrEqual(xpBefore + 100);

  // convidado: adiciona, vê na aba e remove
  await page.getByRole("button", { name: "Adicionar Convidado" }).click();
  await pick(page, "Convidados", "Conv E2E");
  await page.keyboard.press("Escape");
  await quiet(page);
  await page.getByRole("button", { name: "Adicionar Convidados" }).click();
  await expectToast(page, "visitantes adicionados");
  await page.getByRole("tab", { name: /Convidados \(1\)/ }).click();
  await expect(page.getByText("Conv E2E")).toBeVisible();
  await quiet(page);
  await page.getByRole("button", { name: "Excluir" }).first().click();
  await confirmYes(page);
  await expectToast(page, "Convidado removido da lista");

  // finalizar a missão
  await quiet(page);
  await page.getByRole("button", { name: "Finalizar" }).click();
  await expectToast(page, "A missão foi finalizada com sucesso");
  await expect(page.getByRole("button", { name: "Finalizar" })).toBeDisabled();
});

test("operador: envia, edita e exclui o feedback da missão finalizada", async ({ page }) => {
  await open(page, "operator");

  await page.getByRole("button", { name: "Feedback" }).click();
  await page.locator(".p-rating-option").last().click();
  await page.getByLabel("Comentário").fill("Ótima missão, feedback do teste E2E.");
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "Feedback salvo com sucesso");
  await expect(page.getByText("Ótima missão, feedback do teste E2E.")).toBeVisible();

  // editar
  await page.getByRole("button", { name: "Editar feedback" }).click();
  // espera o formulário carregar o comentário atual antes de digitar (senão o carregamento sobrescreve o texto novo)
  await expect(page.getByLabel("Comentário")).toHaveValue("Ótima missão, feedback do teste E2E.");
  await page.getByLabel("Comentário").fill("Feedback editado pelo teste E2E.");
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "Feedback salvo com sucesso");
  await expect(page.getByText("Feedback editado pelo teste E2E.")).toBeVisible();

  // curtir o próprio feedback e voltar
  await page.getByRole("button", { name: "Curtir feedback" }).click();
  await expect(page.getByRole("button", { name: "Descurtir feedback" })).toBeVisible({ timeout: 20000 });
  await page.getByRole("button", { name: "Descurtir feedback" }).click();
  await expect(page.getByRole("button", { name: "Curtir feedback" })).toBeVisible({ timeout: 20000 });

  await quiet(page);
  await page.getByRole("button", { name: "Excluir feedback" }).click();
  await confirmYes(page);
  await expectToast(page, "Feedback excluída com sucesso");
  await expect(page.getByText("Feedback editado pelo teste E2E.")).toHaveCount(0);
});
