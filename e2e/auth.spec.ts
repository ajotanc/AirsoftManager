import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { expectToast, pick } from "./crud";
import { rows } from "./api";

test.describe("autenticação", () => {
  test("login com senha errada mostra o erro e com a certa entra; sair volta ao login", async ({ page }) => {
    const { email, password } = JSON.parse(readFileSync("e2e/.auth/operator.json", "utf8"));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");

    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill("senha-errada-123");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expectToast(page, "Falha ao realizar login");
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel("Senha").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 30000 });

    // sair pelo menu lateral (celular)
    await page.getByRole("button", { name: "Abrir menu" }).click();
    await page.getByRole("button", { name: "Sair" }).click();
    await page.waitForURL(/\/(login)?$/, { timeout: 20000 });
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("login valida campos vazios", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("cadastro de visitante: valida senha fraca e cria a conta (e-mail de teste), indo para a verificação", async ({ page }) => {
    // /register só abre na janela de inscrições (depende da data configurada); o cadastro de visitante fica sempre aberto
    await page.goto("/visitor-registration");
    const email = `e2e-register-${randomBytes(4).toString("hex")}@example.invalid`;

    await page.getByLabel("Nome Completo").fill("Teste Registro");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill("fraca");
    await page.getByLabel("Confirmar Senha").fill("outra");
    await page.getByRole("button", { name: "Cadastrar" }).click();
    await expect(page.getByText("A senha deve ter no mínimo 8 caracteres.")).toBeVisible();
    await expect(page.getByText("As senhas não coincidem.")).toBeVisible();

    await pick(page, "Equipe", /./);
    await page.getByLabel("Senha", { exact: true }).fill("Aa1!aaaaZ");
    await page.getByLabel("Confirmar Senha").fill("Aa1!aaaaZ");

    // sem o aceite (caixa desmarcada por padrão) não cadastra
    await expect(page.getByLabel(/Li e aceito/)).not.toBeChecked();
    await page.getByRole("button", { name: "Cadastrar" }).click();
    await expect(page.getByText("Aceite os Termos de Uso e a Política de Privacidade para continuar.")).toBeVisible();
    await expect(page).toHaveURL(/visitor-registration/);

    await page.getByLabel(/Li e aceito/).check();
    await page.getByRole("button", { name: "Cadastrar" }).click();
    await page.waitForURL(/awaiting-verification/, { timeout: 40000 });
    // a data e a versão aceitas ficam registradas no cadastro
    const [created] = await rows("operators", "name", "Teste Registro");
    expect(created?.consent_version).toBeTruthy();
    expect(created?.consent_accepted_at).toBeTruthy();
    await expect(page.locator("body")).toContainText(/e-mail|verifica/i);
  });

  test("recuperar senha valida o e-mail", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByRole("button", { name: /Enviar|Recuperar|Redefinir/i }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
  });

  test("rotas privadas redirecionam quem não está logado", async ({ page }) => {
    for (const path of ["/dashboard", "/profile", "/arsenal", "/management/events", "/administrative/school"]) {
      await page.goto(path);
      await page.waitForURL(/\/login$/, { timeout: 20000 });
    }
  });
});
