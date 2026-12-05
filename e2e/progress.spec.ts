import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { loginAs } from "./session";
import { env, asUser, progressOf } from "./api";
import { quiet, expectToast } from "./crud";
import { functionOf } from "../src/constants/functions";

const session = (role: string) => JSON.parse(readFileSync(`e2e/.auth/${role}.json`, "utf8")) as { userId: string; cookies: string };
const DB = () => env.VITE_APPWRITE_DATABASE_ID;
const call = (role: string, action: string, payload?: unknown) =>
  asUser(session(role).cookies, "POST", `/functions/${functionOf(action)}/executions`, {
    body: JSON.stringify({ action, payload }), async: false, method: "POST", headers: { "content-type": "application/json" },
  }).then((r) => ({ http: r.status, status: r.json.responseStatusCode as number, body: JSON.parse(r.json.responseBody || "{}") }));

test.describe("XP e insígnias só no servidor", () => {
  test("o operador não consegue gravar o próprio progresso direto no banco", async () => {
    const { userId, cookies } = session("operator");

    const update = await asUser(cookies, "PATCH", `/tablesdb/${DB()}/tables/operator_progress/rows/${userId}`, { data: { xp: 999999, level: 100 } });
    expect([401, 403, 404]).toContain(update.status);

    const create = await asUser(cookies, "POST", `/tablesdb/${DB()}/tables/operator_progress/rows`, {
      rowId: "unique()", data: { xp: 999999, level: 100, prestige: 9, badges: ["prestige_master"] },
    });
    expect([401, 403]).toContain(create.status);

    // e o que o servidor tem continua dentro do esperado
    expect((await progressOf(userId)).xp).toBeLessThan(999999);
  });

  test("a função recusa quem não tem o papel (check-in, pagamento e sincronizar outro operador)", async () => {
    const admin = session("admin");
    expect((await call("operator", "event.checkin", { eventId: "x", operatorId: admin.userId })).body.code).toBe("forbidden");
    expect((await call("operator", "payment.settle", { paymentId: "x" })).body.code).toBe("forbidden");
    expect((await call("operator", "progress.sync", { operatorId: admin.userId })).body.code).toBe("forbidden");
    expect((await call("operator", "event.checkin_guest", { participationId: "x" })).body.code).toBe("forbidden");
  });

  test("salvar o perfil sincroniza as insígnias no servidor e a tela mostra o nível gravado", async ({ page }) => {
    const { userId } = session("operator");
    await loginAs(page, "operator");
    await page.goto("/profile");
    await page.getByLabel("Instagram").fill("e2e_progresso");
    await quiet(page);
    await page.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "Dados salvos com sucesso");

    // o perfil completo rende insígnias de perfil (sincronizadas pela função, não pelo app)
    await expect
      .poll(async () => (await progressOf(userId)).badges, { timeout: 30000, message: "insígnias gravadas pelo servidor" })
      .toEqual(expect.arrayContaining(["terms_compliant", "blood_type_ready", "emergency_ready", "social_media_elite"]));

    const progress = await progressOf(userId);
    expect(progress.xp).toBeGreaterThan(0);

    // a tela lê o progresso da tabela nova
    await page.goto("/dashboard");
    await expect(page.getByText(`Nível ${progress.level}`).first()).toBeVisible({ timeout: 20000 });
    await expect(page.getByText(`${progress.xp % 200} / 200 XP`).first()).toBeVisible();
  });
});
