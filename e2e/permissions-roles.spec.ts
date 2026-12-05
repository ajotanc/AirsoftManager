import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { env, asUser } from "./api";
import { functionOf } from "../src/constants/functions";

// Etapa 1 dos cargos configuráveis: a tabela `roles` existe com os cargos padrão, todo usuário lê, e ninguém do app escreve nela.
const session = (role: string) => JSON.parse(readFileSync(`e2e/.auth/${role}.json`, "utf8")) as { userId: string; cookies: string };
const DB = () => env.VITE_APPWRITE_DATABASE_ID;
const rowPath = (id = "") => `/tablesdb/${DB()}/tables/roles/rows${id ? `/${id}` : ""}`;

test.describe("cargos configuráveis (tabela roles)", () => {
  test("os cargos padrão estão cadastrados, com Administrador travado, Mídia criando eventos e a escola para todos menos recruta e visitante", async () => {
    const operator = session("operator");
    const rows = ((await asUser(operator.cookies, "GET", rowPath())).json.rows ?? []) as { $id: string; name: string; capabilities: string[]; system: boolean; locked: boolean }[];
    const byKey = Object.fromEntries(rows.map((row) => [row.$id, row]));

    for (const key of ["admin", "administrative", "financial", "event", "media", "armorer", "uniform", "operator", "recruit", "visitor"]) expect(byKey[key], key).toBeTruthy();
    expect(byKey.admin).toMatchObject({ locked: true, system: true });
    expect(byKey.admin!.capabilities).toContain("roles.manage");
    for (const key of ["operator", "recruit", "visitor"]) expect(byKey[key], key).toMatchObject({ system: true });
    expect(byKey.operator!.capabilities).toEqual(["school.view"]);
    expect(byKey.recruit!.capabilities).toEqual([]);
    expect(byKey.visitor!.capabilities).toEqual([]);
    expect([...byKey.media!.capabilities].sort()).toEqual(["birthdays.view", "events.manage", "events.view", "operators.view", "school.view"]);
  });

  test("nem operador nem admin escrevem direto na tabela: mudar cargo só pela função", async () => {
    for (const role of ["operator", "admin"]) {
      const user = session(role);
      expect([401, 403], `${role} altera`).toContain((await asUser(user.cookies, "PATCH", rowPath("media"), { data: { capabilities: ["roles.manage"] } })).status);
      expect([401, 403], `${role} apaga`).toContain((await asUser(user.cookies, "DELETE", rowPath("media"))).status);
      expect([401, 403], `${role} cria`).toContain((await asUser(user.cookies, "POST", rowPath(), { rowId: "intruso", data: { name: "Intruso", capabilities: ["roles.manage"] } })).status);
    }
  });
});

// Etapa 2: o servidor decide pelas capacidades do cargo; editar um cargo atualiza os rótulos de todos que o têm.
test.describe("cargos configuráveis: servidor", () => {
  type Session = { userId: string; cookies: string };
  const users: Record<string, Session> = {};
  const create = (role: string) => JSON.parse(execFileSync("node", ["scripts/dev-session.mjs", "create", "--role", role], { encoding: "utf8" }).trim().split(/\r?\n/).pop()!) as Session;
  const call = (user: Session, action: string, payload?: unknown) =>
    asUser(user.cookies, "POST", `/functions/${functionOf(action)}/executions`, {
      body: JSON.stringify({ action, payload }), async: false, method: "POST", headers: { "content-type": "application/json" },
    }).then((r) => ({ status: r.json.responseStatusCode as number, body: JSON.parse(r.json.responseBody || "{}") }));
  const asKey = (method: string, path: string) =>
    fetch(`${env.VITE_APPWRITE_ENDPOINT}${path}`, { method, headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY! } })
      .then(async (r) => ({ status: r.status, json: (await r.json().catch(() => ({}))) as Record<string, any> }));
  const labelsOf = async (user: Session) => ((await asKey("GET", `/users/${user.userId}`)).json.labels ?? []) as string[];

  test.beforeAll(() => {
    for (const role of ["admin", "administrative", "operator"]) users[role] = create(role);
    users.alvo = create("operator");
  });
  test.afterAll(() => {
    for (const user of Object.values(users)) execFileSync("node", ["scripts/dev-session.mjs", "cleanup", user.userId], { stdio: "inherit" });
  });

  test("os rótulos da conta seguem o cargo: Administrador tem tudo, operador só a escola", async () => {
    const admin = await labelsOf(users.admin!);
    expect(admin).toEqual(expect.arrayContaining(["admin", "cRolesManage", "cSettingsManage", "cEventsManage", "cFinanceManage"]));
    expect(await labelsOf(users.operator!)).toEqual(["operator", "cSchoolView"]);
  });

  test("só quem tem roles.manage cria cargo; ninguém concede ou atribui o que não tem", async () => {
    const key = `e2e_${Date.now().toString(36)}`;
    try {
      expect((await call(users.operator!, "role.save", { key, name: "x", capabilities: [] })).status).toBe(403);
      expect((await call(users.administrative!, "role.save", { key, name: "x", capabilities: [] })).status).toBe(403);

      const made = await call(users.admin!, "role.save", { key, name: "[E2E] Cargo", description: "teste", capabilities: ["events.view", "finance.manage"] });
      expect(made.body.role).toMatchObject({ system: false, locked: false, capabilities: ["events.view", "finance.manage"] });
      expect((await call(users.admin!, "role.save", { key: "admin", name: "Admin", capabilities: [] })).status).toBe(409);

      // gestão administrativa atribui cargos que não passam das capacidades dela, mas não o de Administrador nem este (tem finanças)
      expect((await call(users.administrative!, "operator.manage", { operatorId: users.alvo!.userId, data: { role: "admin" } })).status).toBe(403);
      expect((await call(users.administrative!, "operator.manage", { operatorId: users.alvo!.userId, data: { role: key } })).status).toBe(403);
      expect((await call(users.administrative!, "operator.manage", { operatorId: users.alvo!.userId, data: { role: "media" } })).body.ok).toBe(true);
      expect(await labelsOf(users.alvo!)).toEqual(["media", "cOperatorsView", "cBirthdaysView", "cSchoolView", "cEventsView", "cEventsManage"]);
      // ninguém mexe em quem tem mais poder (o admin)
      expect((await call(users.administrative!, "operator.manage", { operatorId: users.admin!.userId, data: { status: false } })).status).toBe(403);

      // o admin atribui o cargo novo; os rótulos vêm junto; editar o cargo atualiza quem o tem; mudar de cargo troca os rótulos
      const assigned = await call(users.admin!, "operator.manage", { operatorId: users.alvo!.userId, data: { role: key } });
      expect(assigned.body.ok, JSON.stringify(assigned.body)).toBe(true);
      expect(await labelsOf(users.alvo!)).toEqual(["cEventsView", "cFinanceManage"]); // a chave tem "_": só os rótulos de capacidade
      const edited = await call(users.admin!, "role.save", { key, name: "[E2E] Cargo", capabilities: ["birthdays.view"] });
      expect(edited.body.updated).toBe(1);
      expect(await labelsOf(users.alvo!)).toEqual(["cBirthdaysView"]);

      // cargo em uso não se apaga; sem ninguém, apaga
      expect((await call(users.admin!, "role.delete", { key })).status).toBe(409);
      expect((await call(users.admin!, "operator.manage", { operatorId: users.alvo!.userId, data: { role: "operator" } })).body.ok).toBe(true);
      expect(await labelsOf(users.alvo!)).toEqual(["operator", "cSchoolView"]);
      expect((await call(users.admin!, "role.delete", { key })).body.ok).toBe(true);
      expect((await call(users.admin!, "role.delete", { key: "operator" })).status).toBe(409);
    } finally {
      await asKey("DELETE", `/tablesdb/${DB()}/tables/roles/rows/${key}`);
    }
  });

  test("as permissões das tabelas leem a capacidade: quem tem settings.manage altera as configurações, quem não tem, não", async () => {
    const key = `e2e_${Date.now().toString(36)}`;
    const [setting] = ((await asKey("GET", `/tablesdb/${DB()}/tables/settings/rows`)).json.rows ?? []) as { $id: string; team_name: string }[];
    const original = setting!.team_name;
    // (o Appwrite aceita sem checar quando o valor não muda: cada tentativa usa um valor novo)
    let attempt = 0;
    const rename = (user: Session) => asUser(user.cookies, "PATCH", `/tablesdb/${DB()}/tables/settings/rows/${setting!.$id}`, { data: { team_name: `${original}${"x".repeat(++attempt)}` } });
    try {
      const tablePermissions = (await asKey("GET", `/tablesdb/${DB()}/tables/settings`)).json.$permissions as string[];
      expect(tablePermissions).toContain('update("label:cSettingsManage")');
      expect(tablePermissions.some((permission) => permission.includes("label:admin"))).toBe(false);

      await call(users.admin!, "role.save", { key, name: "[E2E] Config", capabilities: ["settings.manage"] });
      await call(users.admin!, "operator.manage", { operatorId: users.alvo!.userId, data: { role: key } });

      expect((await rename(users.operator!)).status).toBe(401);
      expect((await rename(users.alvo!)).status).toBe(200);

      // tira a capacidade do cargo: o mesmo usuário perde o acesso na hora, sem mexer nele
      await call(users.admin!, "role.save", { key, name: "[E2E] Config", capabilities: ["events.view"] });
      expect((await rename(users.alvo!)).status).toBe(401);
    } finally {
      await fetch(`${env.VITE_APPWRITE_ENDPOINT}/tablesdb/${DB()}/tables/settings/rows/${setting!.$id}`, {
        method: "PATCH", headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY!, "Content-Type": "application/json" },
        body: JSON.stringify({ data: { team_name: original } }),
      });
      await call(users.admin!, "operator.manage", { operatorId: users.alvo!.userId, data: { role: "operator" } });
      await call(users.admin!, "role.delete", { key });
      await asKey("DELETE", `/tablesdb/${DB()}/tables/roles/rows/${key}`);
    }
  });
});
