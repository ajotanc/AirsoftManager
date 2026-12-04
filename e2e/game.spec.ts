import { test, expect } from "@playwright/test";
import { loginAs } from "./session";
import { quiet, pick, search, row, expectToast, confirmYes } from "./crud";

test("avaliações: votar em um operador, editar e excluir o voto", async ({ page }) => {
  await loginAs(page, "operator");
  await page.goto("/game/ratings");

  await page.getByRole("button", { name: "Novo" }).click();
  await pick(page, "Operador", "E2E1");
  // dá 4 estrelas em cada habilidade
  const ratings = page.getByRole("dialog").locator(".p-rating");
  const total = await ratings.count();
  expect(total).toBeGreaterThan(0);
  for (let i = 0; i < total; i++) await ratings.nth(i).locator(".p-rating-option").nth(3).click();
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "Voto Confirmado");
  await search(page, "E2E1");
  await expect(row(page, "E2E1")).toBeVisible();

  // editar: troca a primeira habilidade para 2 estrelas
  await row(page, "E2E1").getByRole("button", { name: "Editar" }).click();
  await page.getByRole("dialog").locator(".p-rating").first().locator(".p-rating-option").nth(1).click();
  await quiet(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expectToast(page, "Voto Confirmado");

  await quiet(page);
  await row(page, "E2E1").getByRole("button", { name: "Excluir" }).click();
  await confirmYes(page);
  await expectToast(page, "excluído com sucesso");
  await expect(row(page, "E2E1")).toHaveCount(0);
});

// Telas de leitura: abrem para o papel certo, sem erro de página e com o conteúdo principal.
const reads: { path: string; role: "operator" | "admin"; text: RegExp }[] = [
  { path: "/game/badges", role: "operator", text: /Insígnias|Badges|Conquistas/i },
  { path: "/game/player-card", role: "operator", text: /./ },
  { path: "/game/card", role: "operator", text: /./ },
  { path: "/management/birthdays", role: "admin", text: /Aniversari/i },
  { path: "/administrative/schedules", role: "operator", text: /Cronograma/i },
  { path: "/administrative/finance/payments", role: "operator", text: /Pagamento|Transa/i },
  { path: "/administrative/finance/transparency", role: "operator", text: /./ },
];

for (const { path, role, text } of reads) {
  test(`abre ${path} como ${role} sem erro de página`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await loginAs(page, role);
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("body")).toContainText(text, { timeout: 20000 });
    expect(errors).toEqual([]);
  });
}
