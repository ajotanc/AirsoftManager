import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

// Cria os usuários de teste (scripts/dev-session.mjs) antes de tudo; o teardown apaga.
export default function globalSetup() {
  mkdirSync("e2e/.auth", { recursive: true });
  execFileSync("node", ["scripts/dev-session.mjs", "sweep"], { stdio: "inherit" }); // sobras de execuções interrompidas
  execFileSync("node", ["scripts/dev-session.mjs", "seed-operators", "5"], { stdio: "inherit" });
  for (const role of ["operator", "admin"]) {
    const out = execFileSync("node", ["scripts/dev-session.mjs", "create", "--role", role], { encoding: "utf8" });
    writeFileSync(`e2e/.auth/${role}.json`, out);
  }
}
