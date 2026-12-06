import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { loginAs } from "./session";

// Telas de gestão. O router só controla a UX; a barreira real é a permissão do Appwrite.
const adminPages = [
  "/management/settings",
  "/management/operators",
  "/management/events",
  "/management/tournaments",
  "/management/birthdays",
  "/management/guests",
  "/management/schedules",
  "/management/finance/payments",
  "/management/finance/goals",
  "/management/finance/benefits",
  "/management/finance/cashflow",
  "/management/armory/maintenance",
];
const widths = [320, 375, 390];

test.describe("acesso", () => {
  for (const path of adminPages) {
    test(`admin acessa ${path} sem erro de página`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await loginAs(page, "admin");
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(page.locator("main, #app").first()).toBeVisible();
      expect(errors).toEqual([]);
    });

    test(`operador é barrado em ${path}`, async ({ page }) => {
      await loginAs(page, "operator");
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(new URL(page.url()).pathname).toBe("/dashboard");
    });
  }

  test("sem sessão, /management redireciona para o login", async ({ page }) => {
    await page.goto("/management/settings");
    await page.waitForLoadState("networkidle");
    expect(new URL(page.url()).pathname).toBe("/login");
  });
});

test.describe("acessibilidade (admin)", () => {
  for (const path of adminPages) {
    for (const width of widths) {
      test(`axe WCAG A/AA em ${path} a ${width}px (admin)`, async ({ page }) => {
        await loginAs(page, "admin");
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        expect(new URL(page.url()).pathname).toBe(path);
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ") + " " + n.html.slice(0, 300)).join(" | ")}`)).toEqual([]);
      });
    }
  }
});
