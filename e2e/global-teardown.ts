import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";

// Apaga todos os usuários de teste; uma falha em um não impede apagar os outros.
export default function globalTeardown() {
  const failed: string[] = [];
  for (const role of ["operator", "admin"]) {
    const file = `e2e/.auth/${role}.json`;
    if (!existsSync(file)) continue;
    const { userId } = JSON.parse(readFileSync(file, "utf8"));
    try {
      execFileSync("node", ["scripts/dev-session.mjs", "cleanup", userId], { stdio: "inherit" });
    } catch {
      failed.push(userId);
    }
  }
  try {
    execFileSync("node", ["scripts/dev-session.mjs", "sweep"], { stdio: "inherit" });
  } catch {
    failed.push("sweep");
  }
  if (failed.length) throw new Error(`Usuários de teste NÃO apagados (apague com cleanup): ${failed.join(", ")}`);
  rmSync("e2e/.auth", { recursive: true, force: true });
}
