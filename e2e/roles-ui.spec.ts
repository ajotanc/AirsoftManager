import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { loginAs } from "./session";
import { env, asUser } from "./api";
import { confirmYes, expectToast, quiet, uniq } from "./crud";

// Cargos configuráveis na prática: o que cada cargo enxerga no app e a tela de Configurações > Cargos e permissões.
const created: { userId: string }[] = [];
const sessionOf = (role: string) => {
  const session = JSON.parse(execFileSync("node", ["scripts/dev-session.mjs", "create", "--role", role], { encoding: "utf8" }).trim().split(/\r?\n/).pop()!) as { userId: string; cookies: string };
  created.push(session);
  return session;
};
test.afterAll(() => {
  for (const { userId } of created) execFileSync("node", ["scripts/dev-session.mjs", "cleanup", userId], { stdio: "inherit" });
});

const open = async (page: Page, cookies: string, path: string) => {
  await page.addInitScript((c) => localStorage.setItem("cookieFallback", c), cookies);
  await page.goto(path);
  await page.waitForLoadState("networkidle");
};

/** Pergunta à store do app o que o cargo atual pode (a mesma conta que o menu e as rotas fazem). */
const can = (page: Page, capability: string) =>
  page.evaluate((key) => {
    const app = (document.querySelector("#app") as any).__vue_app__;
    return app.config.globalProperties.$pinia._s.get("auth").can(key) as boolean;
  }, capability);

test("Mídia: cria eventos e vê eventos, aniversariantes e operadores; não vê dinheiro nem configurações", async ({ page }) => {
  const media = sessionOf("media");
  await open(page, media.cookies, "/dashboard");

  expect(await can(page, "events.view")).toBe(true);
  expect(await can(page, "events.manage")).toBe(true);
  expect(await can(page, "birthdays.view")).toBe(true);
  expect(await can(page, "operators.view")).toBe(true);
  expect(await can(page, "school.view")).toBe(true);
  for (const capability of ["finance.manage", "settings.manage", "roles.manage", "guests.manage", "operators.manage", "operators.personal_data"]) {
    expect(await can(page, capability), capability).toBe(false);
  }

  // as telas liberadas abrem; as outras voltam para o painel
  await page.goto("/management/birthdays");
  await expect(page).toHaveURL(/\/management\/birthdays/);
  await page.goto("/management/settings");
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/management/finance/payments");
  await expect(page).toHaveURL(/\/dashboard/);
});

test("a escola é de todos os operadores, menos recruta e visitante", async ({ page }) => {
  for (const [role, expected] of [["operator", true], ["uniform", true], ["recruit", false], ["visitor", false]] as const) {
    const user = sessionOf(role);
    await open(page, user.cookies, "/dashboard");
    expect(await can(page, "school.view"), role).toBe(expected);
    await page.evaluate(() => localStorage.clear());
  }
});

test("Configurações > Cargos: o admin cria, edita e apaga um cargo", async ({ page }) => {
  await loginAs(page, "admin");
  await page.goto("/management/settings");
  await expect(page.getByRole("heading", { name: "Cargos e permissões" })).toBeVisible({ timeout: 20000 });

  // os cargos padrão aparecem, com Administrador travado e os do sistema protegidos
  const list = page.getByRole("list", { name: "Cargos cadastrados" });
  await expect(list.getByText("Administrador")).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar o cargo Administrador" })).toBeDisabled();
  for (const name of ["Operador", "Recruta", "Visitante"]) await expect(page.getByRole("button", { name: `Apagar o cargo ${name}` })).toBeDisabled();

  // salvar e apagar atualizam a lista na tela sem pedir os cargos de novo ao servidor
  const refetches: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "GET" && /\/tables\/roles\/rows/.test(request.url())) refetches.push(request.url());
  });

  const name = uniq("Locutor");
  let key = "";
  try {
    // cria
    await page.getByRole("button", { name: "Novo cargo" }).click();
    await page.getByLabel("Nome do cargo").fill(name);
    key = await page.getByLabel("Chave (não muda depois)").inputValue();
    expect(key).toMatch(/^e2e_locutor_/);
    await page.getByLabel("Ver a lista de eventos").check();
    await quiet(page);
    await page.getByRole("button", { name: "Salvar cargo" }).click();
    await expectToast(page, "Cargo salvo");
    await expect(list.getByText(name)).toBeVisible();
    await expect(list.getByRole("listitem").filter({ hasText: name })).toContainText("1 permissão");

    // edita: acrescenta aniversariantes; a chave não muda
    await page.getByRole("button", { name: `Editar o cargo ${name}` }).click();
    await expect(page.getByLabel("Chave (não muda depois)")).toBeDisabled();
    await page.getByLabel("Ver aniversariantes").check();
    await quiet(page);
    await page.getByRole("button", { name: "Salvar cargo" }).click();
    await expectToast(page, "Cargo salvo");
    await expect(list.getByRole("listitem").filter({ hasText: name })).toContainText("2 permissão");

    // nome em branco é recusado na tela
    await page.getByRole("button", { name: `Editar o cargo ${name}` }).click();
    await page.getByLabel("Nome do cargo").fill("");
    await page.getByRole("button", { name: "Salvar cargo" }).click();
    await expect(page.getByText("Dê um nome ao cargo.")).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();

    // apaga
    await page.getByRole("button", { name: `Apagar o cargo ${name}` }).click();
    await quiet(page);
    await confirmYes(page);
    await expectToast(page, "Cargo apagado");
    await expect(list.getByText(name)).toHaveCount(0);
    expect(refetches, "nenhuma releitura da tabela de cargos depois de salvar/apagar").toEqual([]);
  } finally {
    if (key) {
      await fetch(`${env.VITE_APPWRITE_ENDPOINT}/tablesdb/${env.VITE_APPWRITE_DATABASE_ID}/tables/roles/rows/${key}`, {
        method: "DELETE", headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY! },
      });
    }
  }
});

test("quem não tem roles.manage não vê a tela de cargos nem abre as configurações", async ({ page }) => {
  const administrative = sessionOf("administrative");
  await open(page, administrative.cookies, "/management/settings");
  await expect(page).toHaveURL(/\/dashboard/);
  expect(await can(page, "roles.manage")).toBe(false);
  void asUser;
});
