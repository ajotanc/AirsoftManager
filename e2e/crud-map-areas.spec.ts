import { test, expect, type Page } from "@playwright/test";
import { loginAs } from "./session";
import { rows, env } from "./api";
import { uniq } from "./crud";

const openMap = async (page: Page) => {
  await loginAs(page, "admin");
  await page.goto("/dashboard");
  const map = page.locator("#tactical-map.leaflet-container");
  await expect(map.locator(".tactical-rotated-box").first()).toBeVisible({ timeout: 30000 });
  await map.scrollIntoViewIfNeeded();
  return map;
};

const removeRow = (id: string) =>
  fetch(`${env.VITE_APPWRITE_ENDPOINT}/tablesdb/${env.VITE_APPWRITE_DATABASE_ID}/tables/map_areas/rows/${id}`, {
    method: "DELETE", headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY! },
  });

test("áreas do mapa: desenhar, renomear, salvar, ajustar pontos e excluir", async ({ page }) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(15000);
  const name = uniq("Area");
  const map = await openMap(page);
  // posições no canto esquerdo do mapa, fora da arena; relativas ao mapa, porque a página ainda se acomoda enquanto carrega
  const click = async (x: number, y: number, button: "left" | "right" = "left") => {
    await map.click({ position: { x, y }, button });
    await page.waitForTimeout(400); // dois cliques seguidos seriam um duplo clique (zoom)
  };
  const menu = (item: string) => page.getByRole("menuitem", { name: item, exact: true }).click({ timeout: 10000 });
  const stored = async () => (await rows("map_areas", "name", name))[0];

  try {
    await page.getByRole("button", { name: "Ferramentas de Administração" }).click();
    await page.getByRole("button", { name: "Modo Edição" }).click();
    await click(90, 150);
    await click(190, 150);
    await click(140, 260);
    await click(140, 190, "right");
    await menu("Renomear");
    await page.getByLabel("Nome da área").fill(name);
    await page.getByRole("button", { name: "Aplicar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await click(140, 190, "right");
    await menu("Salvar");
    await expect.poll(async () => JSON.parse((await stored())?.points ?? "[]").length, { timeout: 20000 }).toBe(3);
    const before = (await stored())!.points;

    // desenhar por cima de uma área existente: fica um nível acima
    await click(140, 180, "right");
    await menu("Nova área aqui");
    await click(170, 170);
    await click(150, 200);
    await click(160, 185, "right");
    await menu("Renomear");
    await page.getByLabel("Nome da área").fill(`${name} topo`);
    await page.getByRole("button", { name: "Aplicar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await click(160, 185, "right");
    await menu("Salvar");
    const top = async () => (await rows("map_areas", "name", `${name} topo`))[0];
    await expect.poll(async () => (await top())?.z ?? 0, { timeout: 20000 }).toBeGreaterThan((await stored())!.z);
    await removeRow((await top())!.$id);
    await page.reload();
    await expect(map.getByText(name, { exact: true })).toBeVisible({ timeout: 30000 });
    await page.getByRole("button", { name: "Ferramentas de Administração" }).click();
    await page.getByRole("button", { name: "Modo Edição" }).click();
    await page.waitForLoadState("networkidle").catch(() => {});
    await map.scrollIntoViewIfNeeded();

    // clicar no desenho libera os pontos; mexer não salva sozinho
    await click(140, 165);
    const vertices = map.locator(".area-handle-vertex");
    await expect(vertices).toHaveCount(3);
    // clicar num ponto só o seleciona: nem o mapa nem a página saem do lugar
    const place = async () => ({ ...(await vertices.first().boundingBox())!, scroll: await page.evaluate(() => [...document.querySelectorAll("*")].reduce((sum, el) => sum + el.scrollTop, 0)) });
    const initial = await place();
    await page.mouse.click(initial.x + 7, initial.y + 7);
    await page.waitForTimeout(600);
    const after = await place();
    expect(Math.abs(after.x - initial.x) + Math.abs(after.y - initial.y), "o ponto não se move").toBeLessThan(6);
    expect(after.scroll).toBe(initial.scroll);
    // arrastar por dentro move o desenho inteiro, sem arrastar o mapa; depois volta para o lugar
    const corners = () => vertices.evaluateAll((list) => list.map((item) => item.getBoundingClientRect()).map(({ x, y }) => [x, y]));
    const drag = async (dx: number, dy: number) => {
        const [a, b, c] = (await corners()) as [number[], number[], number[]];
        const x = (a[0]! + b[0]! + c[0]!) / 3 + 7;
        const y = (a[1]! + b[1]! + c[1]!) / 3 + 25; // abaixo do rótulo, que fica no centro
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y + dy, { steps: 5 });
        await page.mouse.up();
        await page.waitForTimeout(400);
    };
    const canvas = async () => (await map.boundingBox())!;
    const start = await corners();
    const frame = await canvas();
    await drag(40, -30);
    await expect(vertices).toHaveCount(3);
    const moved = await corners();
    const offset = await canvas();
    moved.forEach(([x, y], index) => {
        expect(Math.abs(x! - offset.x - (start[index]![0]! - frame.x) - 40)).toBeLessThan(3);
        expect(Math.abs(y! - offset.y - (start[index]![1]! - frame.y) + 30)).toBeLessThan(3);
    });
    await drag(-40, 30);
    const handle = (await vertices.first().boundingBox())!;
    await page.mouse.move(handle.x + 7, handle.y + 7);
    await page.mouse.down();
    await page.mouse.move(handle.x - 20, handle.y - 20, { steps: 5 });
    await page.mouse.up();
    // cria um quarto ponto pelo meio de um lado e exclui o selecionado com Del
    const middle = (await map.locator(".area-handle-middle").first().boundingBox())!;
    await page.mouse.move(middle.x + middle.width / 2, middle.y + middle.height / 2);
    await page.mouse.down();
    await page.mouse.move(middle.x, middle.y - 30, { steps: 5 });
    await page.mouse.up();
    await expect(vertices).toHaveCount(4);
    await page.keyboard.press("Delete");
    await expect(vertices).toHaveCount(3);
    expect((await stored())!.points, "nada vai ao banco antes de salvar").toBe(before);

    // Esc solta a área sem salvar; um rótulo a mais e a cor nova entram no mesmo salvamento
    await page.keyboard.press("Escape");
    await expect(map.locator(".area-handle")).toHaveCount(0);
    await click(140, 185, "right");
    await menu("Adicionar rótulo aqui");
    await page.getByLabel("Texto do rótulo").fill(`${name} extra`);
    await page.getByRole("button", { name: "Aplicar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(map.locator(".area-label")).toHaveCount(2);
    await map.locator(".area-label").filter({ hasText: "extra" }).click({ button: "right" });
    await menu("Mudar cor");
    await page.getByRole("button", { name: "Cor", exact: true }).click();
    await page.getByRole("textbox", { name: "Código da cor" }).fill("#00ff0080");
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").getByRole("button", { name: /close|fechar/i }).first().click();
    expect((await stored())!.color).not.toBe("#00ff0080");

    // sair do modo salva
    await page.getByRole("button", { name: "Modo Edição" }).click();
    await expect.poll(async () => (await stored())?.points !== before, { timeout: 20000 }).toBe(true);
    await expect(map.locator(".area-handle")).toHaveCount(0);
    await expect.poll(async () => (await stored())?.color, { timeout: 20000 }).toBe("#00ff0080");
    expect(JSON.parse((await stored())!.labels)).toHaveLength(2);

    // "Editar pontos" pelo botão direito e excluir
    await page.getByRole("button", { name: "Modo Edição" }).click();
    await click(140, 190, "right");
    await menu("Editar pontos");
    await expect(map.locator(".area-handle-vertex")).toHaveCount(3);
    await expect(page.getByRole("menuitem", { name: "Excluir ponto" })).toHaveCount(0);
    await map.locator(".area-handle-vertex").first().click({ button: "right" });
    await menu("Excluir ponto");
    await expect(map.locator(".area-handle-vertex")).toHaveCount(2);
    await click(140, 190, "right");
    await menu("Excluir");
    await page.getByRole("button", { name: "Sim", exact: true }).click();
    await expect.poll(async () => await stored(), { timeout: 20000 }).toBeUndefined();
    await expect(map.getByText(name, { exact: true })).toHaveCount(0);
  } finally {
    for (const title of [name, `${name} topo`]) {
      const [left] = await rows("map_areas", "name", title);
      if (left) await removeRow(left.$id);
    }
  }
});

test("rótulo solto: criar fora das áreas, mover, salvar e excluir", async ({ page }) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(15000);
  const name = uniq("Rotulo");
  const map = await openMap(page);
  const stored = async () => (await rows("map_areas", "name", name))[0];
  const menu = (item: string) => page.getByRole("menuitem", { name: item, exact: true }).click();
  const label = map.locator(".tactical-rotated-box").filter({ hasText: name });
  try {
    await page.getByRole("button", { name: "Ferramentas de Administração" }).click();
    await page.getByRole("button", { name: "Modo Edição" }).click();
    await map.click({ position: { x: 150, y: 200 }, button: "right" });
    await expect(page.getByRole("menuitem", { name: "Nova área aqui" })).toHaveCount(0);
    await menu("Adicionar rótulo aqui");
    await page.getByLabel("Texto do rótulo").fill(name);
    await page.getByRole("button", { name: "Aplicar" }).click();
    await expect(label).toBeVisible();
    await expect(map.locator(".area-handle")).toHaveCount(0);
    await label.click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Editar pontos" })).toHaveCount(0);
    await menu("Salvar");
    await expect.poll(async () => (await stored())?.points, { timeout: 20000 }).toBe("[]");
    const before = (await stored())!.labels;

    // arrastar e sair do modo salva a posição nova
    await expect(page.getByRole("menu")).toHaveCount(0);
    const from = (await label.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, from.y + 80, { steps: 5 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Modo Edição" }).click();
    await expect.poll(async () => (await stored())?.labels !== before, { timeout: 20000 }).toBe(true);
    // o rótulo antigo some com um esmaecimento: tem de sobrar um só
    await expect(label).toHaveCount(1);

    await page.getByRole("button", { name: "Modo Edição" }).click();
    await expect(label).toHaveCount(1);
    await label.click();
    await page.keyboard.press("Delete");
    await page.getByRole("button", { name: "Sim", exact: true }).click();
    await expect.poll(async () => await stored(), { timeout: 20000 }).toBeUndefined();
    await expect(label).toHaveCount(0);
  } finally {
    const left = await stored();
    if (left) await removeRow(left.$id);
  }
});

test("com zoom, o mapa pode ser arrastado nos dois sentidos", async ({ page }) => {
  const map = await openMap(page);
  const label = map.locator(".tactical-rotated-box").first();
  await page.getByRole("button", { name: "Travar Mapa" }).click(); // o mapa começa travado
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Aumentar Zoom" }).click();
    await page.waitForTimeout(600);
  }
  const box = (await map.boundingBox())!;
  for (const distance of [120, -120]) {
    const start = (await label.boundingBox())!.y;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + distance, { steps: 10 });
    await page.waitForTimeout(300); // sem inércia
    await page.mouse.up();
    await page.waitForTimeout(600);
    expect(((await label.boundingBox())!.y - start) * Math.sign(distance)).toBeGreaterThan(80);
  }
});
