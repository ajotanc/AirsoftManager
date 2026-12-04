import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const pages = [
  { path: "/privacy", title: "Política de Privacidade", must: ["Quem é o responsável", "Seus direitos", "Cookies e armazenamento"] },
  { path: "/terms", title: "Termos de Uso", must: ["Aceite", "Pagamentos e reembolso", "Lei aplicável"] },
];

for (const { path, title, must } of pages) {
  test.describe(path, () => {
    test("abre sem login com título, data de atualização e seções", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByText(/Atualizada em .* versão \d{4}-\d{2}-\d{2}/)).toBeVisible();
      for (const text of must) await expect(page.getByRole("heading", { level: 2, name: new RegExp(text) })).toBeVisible();
      await expect(page).toHaveTitle(new RegExp(title));
      expect(errors).toEqual([]);
    });

    for (const width of [320, 375, 390]) {
      test(`axe WCAG A/AA a ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
      });
    }
  });
}

test("o índice leva à seção e as duas páginas se linkam", async ({ page }) => {
  await page.goto("/privacy");
  await page.getByRole("navigation", { name: "Neste documento" }).getByRole("link", { name: /Seus direitos/ }).click();
  await expect(page).toHaveURL(/#direitos$/);
  await page.getByRole("contentinfo").getByRole("link", { name: "Termos de Uso" }).click();
  await expect(page).toHaveURL(/\/terms$/);
});

test("login e página inicial linkam termos e privacidade", async ({ page }) => {
  for (const path of ["/", "/login"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: /Privacidade|Política de Privacidade/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Termos/ }).first()).toBeVisible();
  }
});
