import { expect, type Page, type Locator } from "@playwright/test";

/** Prefixo que o `dev-session sweep` usa para apagar sobras; todo dado criado pelos testes começa com ele. */
export const TAG = "[E2E]";
export const uniq = (label: string) => `${TAG} ${label} ${Date.now().toString(36)}`;

/** Escolhe uma opção de um Select/MultiSelect do PrimeVue pelo rótulo do campo. */
export async function pick(page: Page, label: string, option: string | RegExp) {
  const combo = page.getByRole("combobox", { name: label }).first();
  const multi = page.locator(".p-multiselect").filter({ has: combo });
  // clica na raiz do componente: no MultiSelect o combobox é um input oculto
  await page.locator(".p-select, .p-multiselect").filter({ has: combo }).first().click();
  if (await multi.count()) {
    // no MultiSelect o clique do mouse não alterna a opção sob o Playwright; o teclado (setas + espaço) funciona
    const panel = page.locator(".p-multiselect-overlay").last();
    await panel.waitFor();
    await expect.poll(() => panel.getByRole("option").count(), { timeout: 15000, message: `lista de "${label}" vazia` }).toBeGreaterThan(0);
    const names = await panel.getByRole("option").allInnerTexts();
    const index = names.findIndex((n) => (typeof option === "string" ? n.includes(option) : option.test(n)));
    for (let i = 0; i <= index; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    return;
  }
  const panel = page.locator(".p-select-overlay").last();
  const filter = panel.locator(".p-select-filter");
  if (typeof option === "string" && (await filter.isVisible().catch(() => false))) await filter.fill(option);
  await panel.getByRole("option", { name: option }).first().click();
}

/** Linha da tabela que contém o texto. */
export const row = (page: Page, text: string): Locator => page.getByRole("row").filter({ hasText: text });

export async function expectToast(page: Page, text: string | RegExp) {
  const toasts = page.locator(".p-toast-message");
  // avisos antigos ainda podem estar na tela: espera até aparecer o esperado e mostra o que havia se não aparecer
  await expect
    .poll(async () => (await toasts.allInnerTexts()).join(" || "), { timeout: 15000, message: `aviso esperado "${text}"` })
    [typeof text === "string" ? "toContain" : "toMatch"](text as never);
}

/** Filtra a tabela pelo campo "Procurar" (evita depender da paginação). */
export async function search(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Procurar" }).fill(text);
}

/** Confirma o ConfirmDialog do PrimeVue ("Sim"). */
export async function confirmYes(page: Page) {
  await page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "Sim" }).click();
}

export const PIXEL = "e2e/fixtures/pixel.png";

/** Seleciona "Hoje" no DatePicker (campo com `inputId` igual ao nome do campo). */
export async function pickToday(page: Page, id: string) {
  await page.locator(`#${id}`).click();
  // nem todo DatePicker tem barra de botões: clica direto no dia de hoje
  await page.locator('td[data-p-today="true"] > .p-datepicker-day').first().click();
  await page.keyboard.press("Escape").catch(() => {});
}

/** Preenche um InputNumber do PrimeVue. */
export async function fillNumber(page: Page, id: string, value: string) {
  // o InputNumber só atualiza o valor com digitação de verdade; fill() não dispara os eventos dele
  const input = page.locator(`#${id}`);
  await input.click();
  await page.keyboard.press("Control+A");
  await input.pressSequentially(value);
  await page.keyboard.press("Tab");
}

/** Anexa a imagem de teste ao FileUpload do diálogo aberto. */
export async function attachImage(page: Page) {
  await page.locator("input[type=file]").first().setInputFiles(PIXEL);
}

/** Espera os avisos anteriores sumirem, para o próximo aviso não ser confundido com um antigo. */
export async function quiet(page: Page) {
  await expect(page.locator(".p-toast-message")).toHaveCount(0, { timeout: 10000 });
}

/** Marca várias opções de um MultiSelect (teclado, pelo mesmo motivo de `pick`). */
export async function pickMany(page: Page, label: string, options: (string | RegExp)[]) {
  const combo = page.getByRole("combobox", { name: label }).first();
  await page.locator(".p-multiselect").filter({ has: combo }).first().click();
  // as opções chegam do servidor: espera a lista aparecer antes de procurar (sob carga ela demora)
  await expect.poll(() => page.getByRole("option").count(), { timeout: 15000, message: `lista de "${label}" vazia` }).toBeGreaterThan(0);
  const names = await page.getByRole("option").allInnerTexts();
  let at = -1;
  for (const option of options) {
    const index = names.findIndex((n) => (typeof option === "string" ? n.includes(option) : option.test(n)));
    expect(index, `opção "${option}" não encontrada em "${label}" (${names.length} opções: ${names.slice(0, 12).join(", ")})`).toBeGreaterThanOrEqual(0);
    for (; at < index; at++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
  }
  await page.keyboard.press("Escape");
}

/** Seleciona uma data futura (hoje + dias) no DatePicker; avança o mês quando precisa. */
export async function pickFuture(page: Page, id: string, days: number) {
  const target = new Date();
  target.setDate(target.getDate() + days);
  await page.locator(`#${id}`).click();
  const monthsAhead = (target.getFullYear() - new Date().getFullYear()) * 12 + target.getMonth() - new Date().getMonth();
  for (let i = 0; i < monthsAhead; i++) await page.getByRole("button", { name: "Next Month" }).click();
  await page.locator(".p-datepicker-day:not(.p-disabled)").getByText(String(target.getDate()), { exact: true }).first().click();
  await page.keyboard.press("Escape").catch(() => {});
}
