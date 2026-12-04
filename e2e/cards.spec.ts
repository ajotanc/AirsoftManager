import { test, expect } from "@playwright/test";
import { readFileSync, statSync } from "node:fs";
import { loginAs } from "./session";

const operatorId = () => JSON.parse(readFileSync("e2e/.auth/operator.json", "utf8")).userId as string;

// Cartões que o operador baixa como imagem (html-to-image).
// O cartão do jogador (/game/player-card) só libera o download com uma foto: o teste envia uma imagem em "Trocar Imagem".
const cards = [
  { path: "/game/card", button: "Download", photo: false },
  { path: "/game/player-card", button: "Download", photo: true },
];

for (const { path, button, photo } of cards) {
  test(`download do cartão em ${path} gera um PNG com o nome do operador`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await loginAs(page, "operator");
    await page.goto(path);

    const trigger = page.getByRole("button", { name: button });
    await expect(trigger).toBeVisible({ timeout: 30000 });
    if (photo) {
      await expect(trigger).toBeDisabled();
      await page.locator("input[type=file]").first().setInputFiles("e2e/fixtures/pixel.png");
      await expect(trigger).toBeEnabled();
    }
    // espera as imagens do cartão (brasão, avatar, QR) para não baixar um cartão pela metade
    await page.waitForLoadState("networkidle");

    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), trigger.click()]);
    const name = download.suggestedFilename();
    expect(name.endsWith(`-${operatorId()}.png`), name).toBe(true);
    expect(Number(name.split("-")[0])).toBeGreaterThan(0);

    const file = await download.path();
    const bytes = readFileSync(file);
    expect(bytes.subarray(0, 8).toString("hex"), "assinatura PNG").toBe("89504e470d0a1a0a");
    expect(statSync(file).size, "imagem não vazia").toBeGreaterThan(5000);
    expect(errors).toEqual([]);
  });
}
