import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { loginAs, type Role } from "./session";
import { rows } from "./api";

// Posição da base azul (a mesma das configurações). O mapa de satélite é externo: nos testes as imagens são simuladas.
const POSITION = { latitude: -12.890542, longitude: -38.319584 };
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const operatorId = () => JSON.parse(readFileSync("e2e/.auth/operator.json", "utf8")).userId as string;

// zoom e GPS observam as imagens de satélite: força o mapa global, seja qual for a configuração salva
const forceGlobalMap = (page: Page) => page.route("**/tables/settings/rows**", async (route) => {
  const response = await route.fetch();
  await route.fulfill({ response, body: (await response.text()).replace(/"global_map":false/g, '"global_map":true') });
});

const openMap = async (page: Page, role: Role = "operator") => {
  await page.route("**/server.arcgisonline.com/**", (route) => route.fulfill({ body: PIXEL, contentType: "image/png" }));
  await loginAs(page, role);
  await page.goto("/dashboard");
  await expect(page.locator("#tactical-map.leaflet-container")).toBeVisible({ timeout: 30000 });
};

test.describe("mapa tático com GPS liberado", () => {
  test.use({ geolocation: POSITION, permissions: ["geolocation"] });

  test("renderiza o mapa e os controles principais", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await openMap(page);

    for (const name of ["Aumentar Zoom", "Diminuir Zoom", "Atualizar Posição GPS", "Centralizar Mapa", "Tela Cheia", "Transmitir Localização"]) {
      await expect(page.getByRole("button", { name })).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test("zoom muda o nível do mapa", async ({ page }) => {
    await forceGlobalMap(page);
    await openMap(page);
    const tiles = page.locator(".leaflet-tile-pane .leaflet-tile-container").first();
    await expect(tiles).toBeAttached();
    const zoom = () => page.locator("#tactical-map").evaluate((el) => (el as HTMLElement & { _leaflet_id?: number }).className.match(/leaflet-zoom-(\w+)/)?.[0] ?? "");
    void zoom;

    // o nível de zoom está em .leaflet-tile-container[style] (translate3d + escala); compara a escala antes e depois
    const before = await page.locator(".leaflet-tile-pane").innerHTML();
    await page.getByRole("button", { name: "Travar Mapa" }).click(); // o mapa começa travado
    await page.getByRole("button", { name: "Aumentar Zoom" }).click();
    await expect.poll(async () => (await page.locator(".leaflet-tile-pane").innerHTML()) !== before, { timeout: 10000 }).toBe(true);
  });

  test("atualizar posição usa o GPS e recentra o mapa no zoom 17", async ({ page }) => {
    await forceGlobalMap(page);
    await openMap(page);
    const zoomed = page.waitForRequest((request) => /\/tile\/17\//.test(request.url()), { timeout: 15000 });
    await page.getByRole("button", { name: "Atualizar Posição GPS" }).click();
    await zoomed;
    await expect(page.locator(".p-toast-message").filter({ hasText: /Mapa tático/ })).toHaveCount(0);
  });

  test("transmitir localização marca o operador online (sem gravar a posição) e parar desliga", async ({ page }) => {
    test.setTimeout(120000);
    await openMap(page);
    await page.getByRole("button", { name: "Transmitir Localização" }).click();
    await expect(page.getByRole("button", { name: "Parar Transmissão" })).toBeVisible({ timeout: 45000 });

    // o banco só guarda online e a hora da última atividade; a posição vai direto entre aparelhos (P2P), sem ficar gravada
    await expect
      .poll(async () => {
        const [row] = await rows("operator_presence", "$id", operatorId());
        return row?.is_online === true && Date.now() - new Date(row.last_seen).getTime() < 120000;
      }, { timeout: 45000, message: "operador online com atividade recente" })
      .toBe(true);
    const [stored] = await rows("operator_presence", "$id", operatorId());
    expect(stored?.latitude ?? null, "a posição não deve ficar gravada no banco").toBeNull();

    await page.getByRole("button", { name: "Parar Transmissão" }).click();
    await expect(page.getByRole("button", { name: "Transmitir Localização" })).toBeVisible({ timeout: 20000 });
    await expect
      .poll(async () => (await rows("operator_presence", "$id", operatorId()))[0]?.is_online, { timeout: 30000 })
      .toBeFalsy();
  });
});

test.describe("mapa tático com GPS negado", () => {
  test.use({ permissions: [] });

  test("avisa que não deu para obter a posição, sem quebrar o mapa", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await openMap(page);
    await page.getByRole("button", { name: "Atualizar Posição GPS" }).click();
    await expect(page.locator(".p-toast-message").filter({ hasText: /Mapa tático/ })).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#tactical-map.leaflet-container")).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("baixar o mapa tático", () => {
  test.use({ viewport: { width: 1280, height: 720 }, screen: { width: 1920, height: 1080 } });

  test("quem tem cargo baixa um PNG na resolução da tela", async ({ page }) => {
    await openMap(page, "admin");
    const download = page.waitForEvent("download");
    await expect(page.getByRole("button", { name: "Baixar Mapa" })).toHaveCount(0);
    await page.getByRole("button", { name: "Ferramentas de Administração" }).click();
    await page.getByRole("button", { name: "Baixar Mapa" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^\d{13}-mapa-tatico\.png$/);
    await file.saveAs("test-results/mapa-tatico.png");
    // largura e altura ficam no cabeçalho IHDR do PNG
    const png = readFileSync("test-results/mapa-tatico.png");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1920, 1080]);
  });

  test("operador sem cargo não vê o botão", async ({ page }) => {
    await openMap(page);
    await expect(page.getByRole("button", { name: "Camadas do mapa" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ferramentas de Administração" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Baixar Mapa" })).toHaveCount(0);
  });
});
