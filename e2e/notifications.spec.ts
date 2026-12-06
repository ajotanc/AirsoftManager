import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { loginAs } from "./session";
import { env } from "./api";
import { uniq } from "./crud";

const asKey = (method: string, path: string, body?: unknown) =>
  fetch(`${env.VITE_APPWRITE_ENDPOINT}/tablesdb/${env.VITE_APPWRITE_DATABASE_ID}/tables/notifications/rows${path}`, {
    method, headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY!, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

test("sino: ver, marcar como lidas e apagar as lidas", async ({ page }) => {
  test.setTimeout(90000);
  const { userId } = JSON.parse(readFileSync("e2e/.auth/operator.json", "utf8")) as { userId: string };
  const title = uniq("Aviso");
  const created = await asKey("POST", "", {
    rowId: "unique()",
    data: { operator: userId, title, body: "Operadores, hora da avaliação semestral. Revisem as táticas e fiquem prontos para a missão!", url: "/dashboard", read: false },
    permissions: ["read", "update", "delete"].map((action) => `${action}("user:${userId}")`),
  });
  const { $id } = (await created.json()) as { $id: string };
  try {
    await loginAs(page, "operator");
    await page.goto("/dashboard");
    await page.getByRole("button", { name: /^Notificações/ }).click({ timeout: 30000 });
    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByRole("switch", { name: "Avisos neste aparelho" })).toBeVisible();
    await page.getByRole("button", { name: "Marcar todas como lidas" }).click();
    await expect.poll(async () => ((await (await asKey("GET", `/${$id}`)).json()) as { read: boolean }).read).toBe(true);
    await page.getByRole("button", { name: "Apagar lidas" }).click();
    await page.getByRole("button", { name: "Sim", exact: true }).click();
    await expect.poll(async () => (await asKey("GET", `/${$id}`)).status).toBe(404);
  } finally {
    await asKey("DELETE", `/${$id}`);
  }
});

test("mapa: travado não captura o arrasto", async ({ page }) => {
  await loginAs(page, "operator");
  await page.goto("/dashboard");
  const map = page.locator("#tactical-map.leaflet-container");
  const lock = page.getByRole("button", { name: "Travar Mapa" });
  await expect(lock).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  await expect(map).not.toHaveClass(/leaflet-grab/);
  await expect.poll(() => map.evaluate((element) => getComputedStyle(element).touchAction)).toBe("pan-x pan-y");
  await expect(page.getByRole("button", { name: "Aumentar Zoom" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Diminuir Zoom" })).toBeDisabled();
  // roda, duplo clique e teclado: a imagem da arena não muda de tamanho
  const width = () => map.locator(".leaflet-image-layer, .leaflet-tile-container img").first().evaluate((element) => element.getBoundingClientRect().width);
  await map.scrollIntoViewIfNeeded();
  const before = await width();
  await map.hover();
  // mais de um giro: o primeiro era quem religava o zoom
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, -600);
    await page.waitForTimeout(300);
  }
  await map.hover();
  await map.dblclick({ position: { x: 120, y: 120 } });
  await page.keyboard.press("+");
  await page.waitForTimeout(800);
  expect(await width()).toBeCloseTo(before, 0);
  // o cadeado continua valendo em tela cheia
  const fullscreen = page.getByRole("button", { name: "Tela Cheia" });
  await fullscreen.click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await expect(map).not.toHaveClass(/leaflet-grab/);
  await expect(page.getByRole("button", { name: "Aumentar Zoom" })).toBeDisabled();
  await fullscreen.click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await lock.click();
  await expect(map).toHaveClass(/leaflet-grab/);
  await map.hover();
  await page.mouse.wheel(0, -600);
  await expect.poll(width).toBeGreaterThan(before + 5);
});

test("central de comunicados: enviar notificação só no modo notificação", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Gerar comunicado" }).click({ timeout: 30000 });
  const dialog = page.getByRole("dialog");
  const send = dialog.getByRole("button", { name: "Enviar Notificação" });
  await dialog.getByRole("textbox", { name: "Mensagem Formatada" }).fill("Teste");
  await expect(send).toHaveCount(0);
  await dialog.getByRole("switch", { name: "Gerar para notificação" }).click();
  await dialog.getByRole("textbox", { name: "Mensagem Formatada" }).fill("Teste");
  await expect(send).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Copiar Texto" })).toBeVisible();
  await expect(dialog.getByRole("switch", { name: "Gerar para notificação" })).toBeChecked();
});

test("operadores (gestão): filtro começa nos ativos e alterna para todos e inativos", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/operators");
  const status = (label: string) => page.getByRole("row").locator(".p-tag").filter({ hasText: new RegExp("^" + label + "$") });
  await expect(status("Ativo").first()).toBeVisible({ timeout: 30000 });
  await expect(status("Inativo")).toHaveCount(0);
  const box = (await page.getByRole("button", { name: "Mostrando ativos" }).boundingBox())!;
  expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.height - (await page.getByRole("textbox", { name: "Procurar" }).boundingBox())!.height)).toBeLessThanOrEqual(2);
  await page.getByRole("button", { name: "Mostrando ativos" }).click();
  await page.getByRole("button", { name: "Mostrando todos" }).click();
  await expect(page.getByRole("button", { name: "Mostrando inativos" })).toBeVisible();
  await expect(status("Ativo")).toHaveCount(0);
});

test("dashboard: Saúde da Equipe mostra o mês e leva à Transparência Financeira", async ({ page }) => {
  await loginAs(page, "operator");
  await page.goto("/dashboard");
  const card = page.getByRole("link", { name: /Saúde da Equipe/ });
  await expect(card).toContainText("R$", { timeout: 30000 });
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await expect(page).toHaveURL(/cashflow$/);
});
