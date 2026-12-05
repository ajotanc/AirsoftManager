import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { quiet, uniq, pick, search, row, expectToast, confirmYes, pickToday, fillNumber } from "./crud";
import { rows, progressOf } from "./api";

test("pagamentos (gestão): criar, confirmar e bloquear exclusão de pago", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/finance/payments");
  const description = uniq("Pagamento");

  await page.getByRole("button", { name: "Novo" }).click();
  await pick(page, "Operador", "Teste");
  await page.getByLabel("Descrição").fill(description);
  await fillNumber(page, "amount", "10");
  await pickToday(page, "due_date");
  await pick(page, "Categoria", "Vendas");
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "Pagamento cadastrado com sucesso");
  await search(page, description);
  await expect(row(page, description)).toBeVisible();

  // o XP do pagamento (+50) é dado pelo servidor ao confirmar, uma vez só
  const ids = ["admin", "operator"].map((role) => JSON.parse(readFileSync(`e2e/.auth/${role}.json`, "utf8")).userId as string);
  const totalXp = async () => (await Promise.all(ids.map(progressOf))).reduce((sum, p) => sum + p.xp, 0);
  const xpBefore = await totalXp();

  await row(page, description).getByRole("button", { name: "Confirmar Pagamento" }).click();
  await quiet(page);
  await confirmYes(page);
  await expectToast(page, "Pagamento confirmado com sucesso");
  await expect.poll(totalXp, { timeout: 30000, message: "XP do pagamento gravado pelo servidor" }).toBeGreaterThanOrEqual(xpBefore + 50);

  // regra de negócio: pagamento já pago não pode ser excluído (o botão fica desabilitado)
  await expect(row(page, description).getByRole("button", { name: "Excluir Pagamento" })).toBeDisabled();
  await expect(row(page, description).getByRole("button", { name: "Confirmar Pagamento" })).toBeDisabled();
});

test("operadores (gestão): editar cargo em linha", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/operators");
  await search(page, "E2E1");
  const target = row(page, "E2E1");
  await expect(target).toBeVisible({ timeout: 20000 });

  await target.locator(".p-datatable-row-editor-init").click();
  // o seletor de cargo do editor em linha não tem rótulo
  await target.locator(".p-select").click();
  await page.locator(".p-select-overlay").last().getByRole("option").nth(1).click();
  await quiet(page);
  await target.locator(".p-datatable-row-editor-save").click();
  await expectToast(page, "Operador atualizado com sucesso");
});

test("configurações (gestão): editar mostra a barra de salvar e descartar volta ao valor salvo", async ({ page }) => {
  // não salva: as configurações são globais e reais; valida o formulário, a validação e o descarte
  await loginAs(page, "admin");
  await page.goto("/management/settings");
  await expect(page.getByRole("heading", { name: "Configurações do sistema" })).toBeVisible({ timeout: 20000 });

  const name = page.getByLabel("Nome da equipe");
  const original = await name.inputValue();
  const bar = page.getByRole("region", { name: "Salvar alterações" });
  await expect(bar.getByRole("button", { name: "Salvar configurações" })).toBeDisabled();

  await name.fill(original + " (teste)");
  await expect(bar.getByText("Você tem alterações não salvas.")).toBeVisible();
  await expect(bar.getByRole("button", { name: "Salvar configurações" })).toBeEnabled();

  // data digitada: dia e mês não podem trocar de lugar ao sair do campo
  const start = page.getByLabel("Início das inscrições");
  await start.fill("05/12/2031");
  await start.press("Tab");
  await expect(start).toHaveValue("05/12/2031");
  // escolhida no calendário
  await start.click();
  await page.getByRole("button", { name: "Hoje" }).click();
  await expect(start).toHaveValue(new Date().toLocaleDateString("pt-BR"));

  await bar.getByRole("button", { name: "Descartar" }).click();
  await expect(name).toHaveValue(original);
  await expect(bar.getByRole("button", { name: "Salvar configurações" })).toBeDisabled();
});

test("perfil: editar e salvar", async ({ page }) => {
  await loginAs(page, "operator");
  await page.goto("/profile");
  await page.getByLabel("Instagram").fill("e2e_teste");
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "Dados salvos com sucesso");
});

test("perfil: troca a foto de perfil pelo botão acessível", async ({ page }) => {
  await loginAs(page, "operator");
  await page.goto("/profile");
  const change = page.getByRole("button", { name: "Alterar foto de perfil" });
  await expect(change).toBeVisible({ timeout: 20000 });
  // alcançável por teclado
  await change.focus();
  await expect(change).toBeFocused();
  await page.locator("input[type=file]").setInputFiles("e2e/fixtures/pixel.png");
  await expectToast(page, "Foto de perfil atualizada");
});

test("operadores (gestão): a coluna Escola fica verde só para quem foi aprovado nos 3 módulos", async ({ page }) => {
  // E2E1 é aprovado nos três módulos (gravado como a função grava); E2E2 não fez nenhuma prova
  const extras = await rows("operators", "codename", "E2E1");
  expect(extras[0], "operador extra E2E1 criado no setup").toBeTruthy();
  execFileSync("node", ["scripts/dev-session.mjs", "seed-school-pass", extras[0]!.$id], { encoding: "utf8" });

  await loginAs(page, "admin");
  await page.goto("/management/operators");
  const school = (codename: string) => page.getByRole("row").filter({ hasText: codename }).locator(".ri-graduation-cap-line");

  await search(page, "E2E1");
  await expect(school("E2E1")).toBeVisible({ timeout: 20000 });
  await expect(school("E2E1")).toHaveClass(/text-green/);

  await search(page, "E2E2");
  await expect(school("E2E2")).toBeVisible({ timeout: 20000 });
  await expect(school("E2E2")).toHaveClass(/text-red/);
});
