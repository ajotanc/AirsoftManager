import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

export type Role = "operator" | "admin";

/** Entra como o usuário de teste do papel (criado em global-setup) via cookieFallback do Appwrite. */
export async function loginAs(page: Page, role: Role) {
  const { cookies } = JSON.parse(readFileSync(`e2e/.auth/${role}.json`, "utf8"));
  await page.addInitScript((c) => localStorage.setItem("cookieFallback", c), cookies);
}
