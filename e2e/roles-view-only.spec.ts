import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { env } from "./api";

// Cargo só de visualização (o exemplo do dono do sistema): vê as listas, mas não cria, edita nem exclui nada, e só tem os atalhos permitidos.
const KEY = `e2e_soleitura_${Date.now().toString(36)}`;
const ROW = `${env.VITE_APPWRITE_ENDPOINT}/tablesdb/${env.VITE_APPWRITE_DATABASE_ID}/tables/roles/rows`;
const asKey = (method: string, url: string, body?: unknown) =>
  fetch(url, {
    method, headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY!, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

let user: { userId: string; cookies: string };

test.beforeAll(async () => {
  await asKey("POST", ROW, {
    rowId: KEY, permissions: [],
    data: { name: "[E2E] Só leitura", description: "teste", capabilities: ["events.view", "operators.view", "birthdays.view"], system: false, locked: false },
  });
  user = JSON.parse(execFileSync("node", ["scripts/dev-session.mjs", "create", "--role", KEY], { encoding: "utf8" }).trim().split(/\r?\n/).pop()!);
});

test.afterAll(async () => {
  if (user) execFileSync("node", ["scripts/dev-session.mjs", "cleanup", user.userId], { stdio: "inherit" });
  await asKey("DELETE", `${ROW}/${KEY}`);
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript((c) => localStorage.setItem("cookieFallback", c), user.cookies);
});

test("eventos: a lista abre, mas sem Novo, Editar nem Excluir", async ({ page }) => {
  await page.goto("/management/events");
  await expect(page.getByRole("heading", { name: /Evento/i }).or(page.getByText("Evento(s)")).first()).toBeVisible({ timeout: 20000 });
  await expect(page).toHaveURL(/\/management\/events/);
  await expect(page.getByRole("button", { name: "Detalhes" }).first()).toBeVisible({ timeout: 20000 });
  for (const name of ["Novo", "Editar", "Excluir"]) await expect(page.getByRole("button", { name, exact: true }), name).toHaveCount(0);
});

test("operadores: a lista abre, sem edição em linha, ficha médica nem exportação de dados pessoais", async ({ page }) => {
  await page.goto("/management/operators");
  await expect(page).toHaveURL(/\/management\/operators/);
  await expect(page.getByRole("row").nth(1)).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".p-datatable-row-editor-init")).toHaveCount(0);
  for (const name of ["Ficha Médica", "Exportar Lista"]) await expect(page.getByRole("button", { name }), name).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Atualizar" })).toBeVisible();
});

test("aniversariantes abre; o que o cargo não tem volta para o painel", async ({ page }) => {
  await page.goto("/management/birthdays");
  await expect(page).toHaveURL(/\/management\/birthdays/);
  for (const path of ["/management/settings", "/management/guests", "/management/schedules", "/management/finance/payments", "/management/tournaments", "/verify/operator/qualquer"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/dashboard/);
  }
});

test("painel: só os atalhos que o cargo permite", async ({ page }) => {
  await page.goto("/dashboard");
  const shortcuts = page.getByRole("navigation", { name: "Atalhos de gestão" });
  await expect(shortcuts).toBeVisible({ timeout: 20000 });
  for (const name of ["Operadores", "Eventos"]) await expect(shortcuts.getByRole("link", { name }), name).toBeVisible();
  for (const name of ["Pagamentos", "Cronogramas"]) await expect(shortcuts.getByRole("link", { name }), name).toHaveCount(0);
  for (const name of ["Gerar comunicado", "Ler QR do operador"]) await expect(shortcuts.getByRole("button", { name }), name).toHaveCount(0);
});
