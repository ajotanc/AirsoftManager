import { test, expect, type Page } from "@playwright/test";
import { loginAs } from "./session";

/** Faz a prova do módulo respondendo sempre a primeira alternativa. */
async function takeQuiz(page: Page, category: string) {
  await page.goto(`/administrative/school/quiz/${category}`);
  await expect(page.getByText(/Questão 1 de/i)).toBeVisible({ timeout: 20000 });
  const total = Number((await page.getByText(/Questão 1 de \d+/i).first().innerText()).match(/de (\d+)/i)![1]);

  for (let i = 0; i < total; i++) {
    await expect(page.getByText(new RegExp(`Questão ${i + 1} de ${total}`, "i")).first()).toBeVisible();
    await page.locator(".p-steppanel:visible label").first().click();
  }
  await page.getByRole("button", { name: "Finalizar" }).click();
  await expect(page.getByText("Avaliação Concluída!")).toBeVisible({ timeout: 20000 });
  // a tela mostra o resultado antes de gravar: espera o aviso de gravação antes de sair da página
  await expect(page.locator(".p-toast-message").filter({ hasText: /Prova salva|Aprovado/ }).first()).toBeVisible({ timeout: 20000 });
}

test.describe.configure({ mode: "serial" });

const card = (page: Page, label: string) => page.locator(".p-card").filter({ hasText: label });

test("escola: módulos, tentativas e bloqueio de refazer", async ({ page }) => {
  test.setTimeout(180000);
  await loginAs(page, "operator");
  await page.goto("/administrative/school");

  // três módulos pendentes no início
  await expect(page.getByRole("heading", { name: /Escola/ })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Pendente")).toHaveCount(3);

  // 1ª tentativa
  await takeQuiz(page, "fta");
  await page.goto("/administrative/school");
  const fta = card(page, "FTA");
  await expect(fta.getByText("Tentativas: 1")).toBeVisible({ timeout: 20000 });
  const approved = await fta.getByText("Aprovado").isVisible();

  if (!approved) {
    // reprovado: ainda pode refazer (2ª e última tentativa)
    await expect(fta.getByRole("button", { name: "Refazer Prova" })).toBeEnabled();
    await takeQuiz(page, "fta");
    await page.goto("/administrative/school");
    await expect(card(page, "FTA").getByText("Tentativas: 2")).toBeVisible({ timeout: 20000 });
  }

  // aprovado ou com as duas tentativas usadas: não deixa refazer nem pela URL
  await expect(card(page, "FTA").getByRole("button", { name: "Refazer Prova" })).toHaveCount(0);
  await page.goto("/administrative/school/quiz/fta");
  await page.waitForURL("**/administrative/school", { timeout: 20000 });
});

test("escola: recuperação grada cada módulo pendente separadamente", async ({ page }) => {
  test.setTimeout(240000);
  await loginAs(page, "operator");
  await page.goto("/administrative/school/recovery");
  await expect(page.getByText(/70% de aproveitamento em cada módulo/)).toBeVisible({ timeout: 30000 });
  // o texto lista só os módulos pendentes (SAR e RESCOM continuam pendentes depois do teste anterior)
  await expect(page.getByText(/módulo pendente \(.*SAR.*\)/)).toBeVisible();

  const total = Number((await page.getByText(/Questão 1 de \d+/i).first().innerText()).match(/de (\d+)/i)![1]);
  expect(total).toBeGreaterThanOrEqual(20);
  for (let i = 0; i < total; i++) {
    await expect(page.getByText(new RegExp(`Questão ${i + 1} de ${total}`, "i")).first()).toBeVisible();
    await page.locator(".p-steppanel:visible label").first().click();
  }
  await page.getByRole("button", { name: "Finalizar" }).click();

  // resultado por módulo, não só a nota geral
  for (const category of ["SAR", "RESCOM"]) {
    await expect(page.getByRole("listitem").filter({ hasText: category }).filter({ hasText: /\d+\/\d+ \(\d+%\)/ })).toBeVisible({ timeout: 20000 });
  }
  await expect(page.locator(".p-toast-message").filter({ hasText: /Recuperação|Nota Insuficiente/ }).first()).toBeVisible({ timeout: 30000 });
});
