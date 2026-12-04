import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import dayjs from "dayjs";
import { loginAs } from "./session";
import { quiet, expectToast, pickMany } from "./crud";

const operatorId = () => JSON.parse(readFileSync("e2e/.auth/operator.json", "utf8")).userId as string;
const seed = (days: number) => execFileSync("node", ["scripts/dev-session.mjs", "seed-schedule", operatorId(), String(days)], { encoding: "utf8" });

test("cronograma do líder: só finaliza a partir do dia e registra o relatório", async ({ page }) => {
  seed(0);
  seed(5);
  await loginAs(page, "operator");
  await page.goto("/administrative/schedules");

  const todayRow = page.getByRole("row").filter({ hasText: dayjs().format("DD/MM/YYYY") });
  const futureRow = page.getByRole("row").filter({ hasText: dayjs().add(5, "day").format("DD/MM/YYYY") });
  await expect(todayRow).toHaveCount(1, { timeout: 20000 });

  // regra: o líder finaliza no dia da missão (ou depois), não antes
  await expect(todayRow.getByRole("button", { name: "Editar" })).toBeEnabled();
  await expect(futureRow.getByRole("button", { name: "Editar" })).toBeDisabled();

  await todayRow.getByRole("button", { name: "Editar" }).click();
  await expect(page.getByRole("dialog", { name: /Finalizar/ })).toBeVisible();
  await pickMany(page, "Operadores Presentes", ["Teste"]);
  await page.getByLabel("Relatório").fill("Relatório criado pelo teste E2E.");
  await quiet(page);
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expectToast(page, "Relatório registrado com sucesso");
});
