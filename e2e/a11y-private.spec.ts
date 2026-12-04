import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { loginAs } from "./session";

// Telas logadas com o usuário operador criado em global-setup.
const pages = ["/dashboard", "/profile", "/arsenal", "/loadout", "/vehicles", "/game/badges", "/game/ratings", "/administrative/finance/payments"];
const widths = [320, 375, 390];

for (const path of pages) {
  for (const width of widths) {
    test(`axe WCAG A/AA em ${path} a ${width}px (logado)`, async ({ page }) => {
      await loginAs(page, "operator");
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(new URL(page.url()).pathname, "foi redirecionado (sem sessão ou perfil incompleto)").toBe(path);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ") + " " + n.html.slice(0, 300)).join(" | ")}`)).toEqual([]);
    });
  }
}
