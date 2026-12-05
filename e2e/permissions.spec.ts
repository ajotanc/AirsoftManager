import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { env, asUser } from "./api";
import { functionOf } from "../src/constants/functions";

// Prova, pela API (como o app faria), que um operador comum não consegue escalar privilégio nem mexer no dinheiro dos outros.
const DB = () => env.VITE_APPWRITE_DATABASE_ID;
const rowPath = (table: string, id = "") => `/tablesdb/${DB()}/tables/${table}/rows${id ? `/${id}` : ""}`;
const call = (role: string, action: string, payload?: unknown) =>
  asUser(session(role).cookies, "POST", `/functions/${functionOf(action)}/executions`, {
    body: JSON.stringify({ action, payload }), async: false, method: "POST", headers: { "content-type": "application/json" },
  }).then((r) => ({ status: (r.json.responseStatusCode ?? (() => { throw new Error(`execução falhou: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`); })()) as number, body: JSON.parse(r.json.responseBody || "{}") }));
const asKey = (method: string, path: string, body?: unknown) =>
  fetch(`${env.VITE_APPWRITE_ENDPOINT}${path}`, {
    method, headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY!, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (r) => ({ status: r.status, json: (await r.json().catch(() => ({}))) as Record<string, any> }));

test.describe.configure({ mode: "serial" });

// usuários só destes testes: o Appwrite limita as execuções de função por usuário (429), e os usuários compartilhados rodam em outros testes ao mesmo tempo
const sessions: Record<string, { userId: string; cookies: string }> = {};
const session = (role: string) => sessions[role]!;
test.beforeAll(() => {
  for (const role of ["operator", "admin"]) {
    sessions[role] = JSON.parse(execFileSync("node", ["scripts/dev-session.mjs", "create", "--role", role], { encoding: "utf8" }).trim().split(/\r?\n/).pop()!);
  }
});
test.afterAll(() => {
  for (const user of Object.values(sessions)) execFileSync("node", ["scripts/dev-session.mjs", "cleanup", user.userId], { stdio: "inherit" });
});
let subject: { userId: string; cookies: string };
test.beforeAll(() => {
  subject = JSON.parse(execFileSync("node", ["scripts/dev-session.mjs", "create", "--role", "operator"], { encoding: "utf8" }).trim().split(/\r?\n/).pop()!);
});
test.afterAll(() => {
  if (subject) execFileSync("node", ["scripts/dev-session.mjs", "cleanup", subject.userId], { stdio: "inherit" });
});
const callAs = (user: { cookies: string }, action: string, payload?: unknown) =>
  asUser(user.cookies, "POST", `/functions/${functionOf(action)}/executions`, {
    body: JSON.stringify({ action, payload }), async: false, method: "POST", headers: { "content-type": "application/json" },
  }).then((r) => ({ status: (r.json.responseStatusCode ?? (() => { throw new Error(`execução falhou: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`); })()) as number, body: JSON.parse(r.json.responseBody || "{}") }));

test.describe("permissões: escalada de privilégio", () => {
  test("operador comum não escreve direto em operators, payments, cashflow, goals, settings nem rankings", async () => {
    const operator = session("operator");
    const admin = session("admin");

    for (const [table, id] of [["operators", operator.userId], ["operators", admin.userId]] as const) {
      expect([401, 403], `PATCH ${table}/${id}`).toContain((await asUser(operator.cookies, "PATCH", rowPath(table, id), { data: { role: "admin", status: false } })).status);
    }
    expect([401, 403]).toContain((await asUser(operator.cookies, "POST", rowPath("operators"), { rowId: "unique()", data: { name: "x", codename: "x", role: "admin" } })).status);

    const payment = (await asKey("POST", rowPath("payments"), { rowId: "unique()", data: { amount: 1, status: "pending", description: "[E2E] permissões", operator: admin.userId }, permissions: [] })).json;
    try {
      expect([401, 403]).toContain((await asUser(operator.cookies, "PATCH", rowPath("payments", payment.$id), { data: { status: "paid" } })).status);
      expect([401, 403]).toContain((await asUser(operator.cookies, "DELETE", rowPath("payments", payment.$id))).status);
      expect([401, 403]).toContain((await asUser(operator.cookies, "POST", rowPath("payments"), { rowId: "unique()", data: { amount: 1, status: "paid", description: "[E2E] x", operator: operator.userId } })).status);
    } finally {
      await asKey("DELETE", rowPath("payments", payment.$id));
    }

    // PATCH que muda um campo de texto de uma linha que existe (o Appwrite aceita sem checar quando o valor não muda); desfeito pela chave se a permissão estivesse aberta
    for (const table of ["operators", "payments", "cashflow", "goals", "settings", "rankings"]) {
      const [existing] = ((await asKey("GET", `${rowPath(table)}?queries[]=${encodeURIComponent(JSON.stringify({ method: "limit", values: [1] }))}`)).json.rows ?? []) as Record<string, any>[];
      const field = existing && Object.keys(existing).find((key) => !key.startsWith("$") && typeof existing[key] === "string" && existing[key].length > 0 && existing[key].length < 40 && !/^\d{4}-/.test(existing[key]));
      if (!existing || !field) continue;
      const attempt = await asUser(operator.cookies, "PATCH", rowPath(table, existing.$id), { data: { [field]: `${existing[field]}x` } });
      if (attempt.status < 400) await asKey("PATCH", rowPath(table, existing.$id), { data: { [field]: existing[field] } });
      expect([401, 403], `PATCH ${table}`).toContain(attempt.status);
    }
  });

  test("a função recusa papel, status e nota no perfil e a gestão de operadores para quem não é gestor", async () => {
    const operator = subject;

    const saved = await callAs(subject, "operator.save", { data: { role: "admin", status: false, rating: 5, xp: 99999, codename: "E2E Perfil" } });
    expect(saved.body.ok).toBe(true);
    const row = (await asKey("GET", rowPath("operators", operator.userId))).json;
    expect(row.role).toBe("operator");
    expect(row.status).toBe(true);
    expect(row.rating).not.toBe(5);
    expect(row.codename).toBe("E2E Perfil");
    await callAs(subject, "operator.save", { data: { codename: "Teste" } });

    expect((await callAs(subject, "operator.manage", { operatorId: operator.userId, data: { role: "admin" } })).status).toBe(403);
    expect((await callAs(subject, "operator.register", { role: "admin", data: {} })).status).toBe(400);
    expect((await callAs(subject, "operator.register", { role: "recruit", data: {} })).status).toBe(409);
  });

  test("cobrança: o operador só cria para si, nunca já paga; o comprovante volta para pendente", async () => {
    const operator = subject;
    const admin = session("admin");
    const ids: string[] = [];
    try {
      const own = await callAs(subject, "payment.create", { paymentId: "e2eperm" + Date.now(), data: { amount: 10, status: "paid", description: "[E2E] própria", category: "enrollment", reference: "01/2026", operator: operator.userId } });
      expect(own.body.ok).toBe(true);
      ids.push(own.body.payment.$id);
      expect(own.body.payment.status).toBe("created");

      const foreign = await callAs(subject, "payment.create", { paymentId: "e2eperm" + (Date.now() + 1), data: { amount: 10, status: "created", description: "[E2E] alheia", category: "enrollment", reference: "01/2026", operator: admin.userId } });
      expect(foreign.status).toBe(403);

      const receipt = await callAs(subject, "payment.receipt", { paymentId: ids[0], receiptUrl: "https://example.invalid/comprovante.png" });
      expect(receipt.body.payment.status).toBe("pending");
      // o admin não pode ter o comprovante trocado por outro operador
      const adminPayment = (await asKey("POST", rowPath("payments"), { rowId: "unique()", data: { amount: 1, status: "created", description: "[E2E] do admin", operator: admin.userId }, permissions: [] })).json;
      ids.push(adminPayment.$id);
      expect((await callAs(subject, "payment.receipt", { paymentId: adminPayment.$id, receiptUrl: "https://example.invalid/x.png" })).status).toBe(403);
    } finally {
      for (const id of ids) await asKey("DELETE", rowPath("payments", id));
    }
  });

  test("admin gere operadores e o papel vira rótulo da conta; o financeiro/admin escreve direto nas tabelas de dinheiro", async () => {
    const operator = subject;
    const admin = session("admin");
    const labels = async () => ((await asKey("GET", `/users/${operator.userId}`)).json.labels ?? []) as string[];

    try {
      const changed = await call("admin", "operator.manage", { operatorId: operator.userId, data: { role: "event", rating: 2 } });
      expect(changed.body.ok).toBe(true);
      expect(await labels()).toEqual(expect.arrayContaining(["event", "cEventsManage", "cTournamentsManage"]));
      expect((await asKey("GET", rowPath("operators", operator.userId))).json.rating).toBe(2);
    } finally {
      await call("admin", "operator.manage", { operatorId: operator.userId, data: { role: "operator", rating: 0 } });
    }
    expect(await labels()).toEqual(["operator", "cSchoolView"]);
    expect((await asKey("GET", rowPath("operators", operator.userId))).json.role).toBe("operator");

    const created = await asUser(admin.cookies, "POST", rowPath("payments"), { rowId: "unique()", data: { amount: 1, status: "created", description: "[E2E] admin direto", operator: operator.userId } });
    expect(created.status).toBe(201);
    expect((await asUser(admin.cookies, "DELETE", rowPath("payments", created.json.$id))).status).toBe(204);
  });

  test("CPF e dados de saúde: só o dono e a gestão leem; os outros operadores não veem nem na lista pública", async () => {
    const operator = session("operator");
    const admin = session("admin");

    // cada um vê a própria linha; o operador comum não vê a do admin; o admin vê as duas
    expect((await asUser(operator.cookies, "GET", rowPath("operator_private", operator.userId))).status).toBe(200);
    expect([401, 404]).toContain((await asUser(operator.cookies, "GET", rowPath("operator_private", admin.userId))).status);
    const asOperator = await asUser(operator.cookies, "GET", rowPath("operator_private"));
    expect((asOperator.json.rows ?? []).map((row: { $id: string }) => row.$id)).toEqual([operator.userId]);
    expect((await asUser(admin.cookies, "GET", rowPath("operator_private", operator.userId))).json.identity).toBeTruthy();

    // a tabela que todos leem não carrega mais esses dados
    const open = (await asUser(operator.cookies, "GET", rowPath("operators", admin.userId))).json;
    for (const field of ["identity", "blood_type", "mother_name", "emergency_contact", "allergies", "address"]) expect(open[field], field).toBeUndefined();

    // e ninguém escreve direto nela
    expect([401, 403]).toContain((await asUser(operator.cookies, "PATCH", rowPath("operator_private", operator.userId), { data: { identity: "00000000000" } })).status);
  });
});
