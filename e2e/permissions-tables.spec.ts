import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { env, asUser } from "./api";
import { functionOf } from "../src/constants/functions";

// Tabelas que eram abertas a qualquer usuário logado: o operador só mexe nas próprias linhas; gestão e dinheiro seguem o papel.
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
const DB = () => env.VITE_APPWRITE_DATABASE_ID;
const rowPath = (table: string, id = "") => `/tablesdb/${DB()}/tables/${table}/rows${id ? `/${id}` : ""}`;
const asKey = (method: string, path: string, body?: unknown) =>
  fetch(`${env.VITE_APPWRITE_ENDPOINT}${path}`, {
    method, headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY!, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (r) => ({ status: r.status, json: (await r.json().catch(() => ({}))) as Record<string, any> }));
const call = (role: string, action: string, payload?: unknown) =>
  asUser(session(role).cookies, "POST", `/functions/${functionOf(action)}/executions`, {
    body: JSON.stringify({ action, payload }), async: false, method: "POST", headers: { "content-type": "application/json" },
  }).then((r) => ({ status: (r.json.responseStatusCode ?? (() => { throw new Error(`execução falhou: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`); })()) as number, body: JSON.parse(r.json.responseBody || "{}") }));

const firstRow = async (table: string) => ((await asKey("GET", `${rowPath(table)}?queries[]=${encodeURIComponent(JSON.stringify({ method: "limit", values: [1] }))}`)).json.rows ?? [])[0] as Record<string, any> | undefined;

test.describe("permissões: tabelas de gestão e do operador", () => {
  test("operador não altera eventos, torneios, cronogramas, partidas, manutenção nem inscrições", async () => {
    const operator = session("operator");
    for (const table of ["events", "tournaments", "schedules", "tournament_matches", "tournament_teams", "maintenance", "tournament_registrations"]) {
      const row = await firstRow(table);
      const field = row && Object.keys(row).find((key) => !key.startsWith("$") && typeof row[key] === "string" && row[key].length > 0 && row[key].length < 40 && !/^\d{4}-/.test(row[key]));
      if (!row || !field) continue;
      const attempt = await asUser(operator.cookies, "PATCH", rowPath(table, row.$id), { data: { [field]: `${row[field]}x` } });
      if (attempt.status < 400) await asKey("PATCH", rowPath(table, row.$id), { data: { [field]: row[field] } });
      expect([401, 403], `PATCH ${table}`).toContain(attempt.status);
    }
    expect([401, 403]).toContain((await asUser(operator.cookies, "POST", rowPath("tournament_registrations"), { rowId: "unique()", data: { status: "confirmed" } })).status);
  });

  test("notificações: o app não cria avisos nem lê inscrições, e operador comum não dispara comunicados", async () => {
    const operator = session("operator");
    expect([401, 403]).toContain((await asUser(operator.cookies, "POST", rowPath("notifications"), { rowId: "unique()", data: { title: "[E2E] x" } })).status);
    // sem permissão de tabela a listagem responde 200, mas vazia: a inscrição de outra pessoa não aparece
    const created = await asKey("POST", rowPath("push_subscriptions"), { rowId: "unique()", data: { operator: session("admin").userId, endpoint: "https://fcm.googleapis.com/e2e", p256dh: "x", auth: "x" }, permissions: [] });
    expect(created.status).toBe(201);
    try {
      const listed = await asUser(operator.cookies, "GET", rowPath("push_subscriptions"));
      expect(listed.json.rows ?? []).toEqual([]);
      expect([401, 403, 404]).toContain((await asUser(operator.cookies, "GET", rowPath("push_subscriptions", created.json.$id))).status);
    } finally {
      await asKey("DELETE", rowPath("push_subscriptions", created.json.$id));
    }
    expect((await call("operator", "broadcast.notify", { title: "x", body: "x" })).status).toBe(403);
    expect((await call("operator", "event.announce", { eventId: "naoexiste" })).status).toBe(403);
  });

  test("áreas do mapa: operador lê, mas não cria, altera nem apaga", async () => {
    const operator = session("operator");
    expect((await asUser(operator.cookies, "GET", rowPath("map_areas"))).status).toBe(200);
    const row = (await firstRow("map_areas"))!;
    expect([401, 403]).toContain((await asUser(operator.cookies, "POST", rowPath("map_areas"), { rowId: "unique()", data: { name: "[E2E] x" } })).status);
    // com o mesmo valor o Appwrite responde 200 sem gravar: a tentativa precisa mudar o nome
    const attempt = await asUser(operator.cookies, "PATCH", rowPath("map_areas", row.$id), { data: { name: `${row.name}x` } });
    if (attempt.status < 400) await asKey("PATCH", rowPath("map_areas", row.$id), { data: { name: row.name } });
    expect([401, 403]).toContain(attempt.status);
    expect([401, 403]).toContain((await asUser(operator.cookies, "DELETE", rowPath("map_areas", row.$id))).status);
  });

  test("operador não altera as linhas de outro operador (arsenal, loadout, veículo, participação, feedback, carona)", async () => {
    const operator = session("operator");
    const admin = session("admin");
    for (const [table, ownerField] of [["arsenals", "operator"], ["loadouts", "operator"], ["vehicles", "driver"], ["participations", "operator"], ["feedbacks", "operator"]] as const) {
      const rows = ((await asKey("GET", `${rowPath(table)}?queries[]=${encodeURIComponent(JSON.stringify({ method: "equal", attribute: ownerField, values: [admin.userId] }))}`)).json.rows ?? []) as Record<string, any>[];
      const row = rows[0];
      if (!row) continue;
      const field = Object.keys(row).find((key) => !key.startsWith("$") && typeof row[key] === "string" && row[key].length > 0 && row[key].length < 40 && !/^\d{4}-/.test(row[key]));
      if (!field) continue;
      const attempt = await asUser(operator.cookies, "PATCH", rowPath(table, row.$id), { data: { [field]: `${row[field]}x` } });
      if (attempt.status < 400) await asKey("PATCH", rowPath(table, row.$id), { data: { [field]: row[field] } });
      expect([401, 403], `PATCH ${table}`).toContain(attempt.status);
      const del = await asUser(operator.cookies, "DELETE", rowPath(table, row.$id));
      expect([401, 403], `DELETE ${table}`).toContain(del.status);
    }
  });

  test("só o próprio usuário cadastra arsenal, loadout, veículo e nota; só cargo administrativo cadastra a gestão", async () => {
    const operator = session("operator");
    const admin = session("admin");

    // direto na API ninguém cria: tudo passa pela função, que confere o dono
    for (const [table, data] of [["arsenals", { operator: operator.userId }], ["loadouts", { operator: operator.userId }], ["vehicles", { driver: operator.userId }], ["skill_ratings", { voter: operator.userId, target: admin.userId }]] as const) {
      expect([401, 403], `POST ${table}`).toContain((await asUser(operator.cookies, "POST", rowPath(table), { rowId: "unique()", data })).status);
    }
    // gestão: operador comum não cria
    // (o Appwrite valida os campos antes da permissão, então confere a permissão da tabela: criar é só dos rótulos de gestão)
    for (const table of ["events", "tournaments", "schedules", "maintenance", "tournament_matches", "tournament_teams", "tournament_registrations", "payments", "cashflow", "goals", "settings", "rankings"]) {
      const permissions = (await asKey("GET", `/tablesdb/${DB()}/tables/${table}`)).json.$permissions as string[];
      expect(permissions.filter((permission) => permission.startsWith("create(")), table).not.toContain('create("users")');
      expect(permissions.some((permission) => permission.startsWith('create("label:')), table).toBe(true);
    }

    // pela função: em nome de outro é recusado, em nome próprio passa (e o dono apaga a própria linha)
    expect((await call("operator", "row.create", { table: "arsenals", data: { operator: admin.userId, name: "[E2E] roubada" } })).status).toBe(403);
    // nota e convidado têm ação própria (rating.save / guest.save): por row.create a tabela nem é aceita
    expect((await call("operator", "row.create", { table: "skill_ratings", data: { voter: operator.userId, target: admin.userId } })).status).toBe(400);
    expect((await call("operator", "row.create", { table: "visitors", data: { operator: operator.userId } })).status).toBe(400);
    expect((await call("operator", "row.create", { table: "payments", data: {} })).status).toBe(400);

    const own = await call("operator", "row.create", { table: "vehicles", data: { driver: operator.userId, model: "[E2E] Carro", color: "Preto", plate: "E2E0A00", seats: 4 } });
    if (own.body.ok) {
      const id = own.body.row.$id as string;
      expect((await asUser(admin.cookies, "PATCH", rowPath("vehicles", id), { data: { color: "Azul" } })).status).toBe(200); // o admin tem o papel
      expect((await asUser(operator.cookies, "DELETE", rowPath("vehicles", id))).status).toBe(204); // o dono apaga
    }
  });

  test("o dono cria, altera e apaga a própria linha, e a função cuida de curtidas e inscrições", async () => {
    const operator = session("operator");
    const feedbackId = (await asUser(operator.cookies, "POST", rowPath("feedbacks"), { rowId: "unique()", data: { likes: [] } })).json.$id as string | undefined;
    // o feedback exige evento/operador; se a tabela recusar o mínimo, o teste de permissão já foi feito acima
    if (feedbackId) {
      expect((await asUser(operator.cookies, "PATCH", rowPath("feedbacks", feedbackId), { data: { likes: [operator.userId] } })).status).toBe(200);
      expect((await asUser(operator.cookies, "DELETE", rowPath("feedbacks", feedbackId))).status).toBe(204);
    }

    // curtir feedback de outro: só pela função, e só o próprio id entra na lista
    const other = await firstRow("feedbacks");
    if (other) {
      const before = (other.likes ?? []) as string[];
      const liked = await call("operator", "feedback.like", { feedbackId: other.$id });
      expect(liked.body.ok).toBe(true);
      expect(liked.body.feedback.likes.filter((id: string) => !before.includes(id))).toEqual(before.includes(operator.userId) ? [] : [operator.userId]);
      await call("operator", "feedback.like", { feedbackId: other.$id }); // desfaz
    }
  });

  test("inscrição em torneio pago nasce pendente e não vira confirmada pelo app", async () => {
    const operator = session("operator");
    const rows = (await asKey("GET", rowPath("tournaments"))).json.rows as Record<string, any>[];
    // torneio encerrado recusa inscrição nova (409)
    const paid = rows.find((row) => row.is_paid && row.status === "open");
    const free = rows.find((row) => !row.is_paid && row.status === "open");
    const created: string[] = [];
    try {
      if (paid) {
        const result = await call("operator", "tournament.register", { tournamentId: paid.$id });
        expect(result.body.registration.status).toBe("pending");
        created.push(result.body.registration.$id);
      }
      if (free) {
        const result = await call("operator", "tournament.register", { tournamentId: free.$id });
        expect(result.body.registration.status).toBe("confirmed");
        created.push(result.body.registration.$id);
      }
    } finally {
      for (const id of new Set(created)) await asKey("DELETE", rowPath("tournament_registrations", id));
    }
  });

  test("cronograma: só o líder (ou gestor) finaliza; carona: só o motorista responde", async () => {
    const operator = session("operator");
    const admin = session("admin");
    const schedule = (await asKey("POST", rowPath("schedules"), {
      rowId: "unique()", permissions: [],
      data: { type: "training", date: new Date(Date.now() - 86400000).toISOString(), description: "[E2E] permissão", status: "scheduled", leader: admin.userId, operators: [operator.userId], attended: [] },
    })).json;
    try {
      expect((await call("operator", "schedule.finalize", { scheduleId: schedule.$id, data: { report: "x", attended: [operator.userId] } })).status).toBe(403);
      const done = await call("admin", "schedule.finalize", { scheduleId: schedule.$id, data: { report: "ok", attended: [operator.userId, "intruso"] } });
      expect(done.body.schedule).toMatchObject({ status: "completed", attended: [operator.userId] });
      expect((await call("admin", "schedule.finalize", { scheduleId: schedule.$id, data: {} })).status).toBe(409);
    } finally {
      await asKey("DELETE", rowPath("schedules", schedule.$id));
    }
    expect((await call("operator", "carpool.respond", { requestId: "naoexiste", status: "accepted" })).status).not.toBe(200);
  });

  test("notas: uma por companheiro, de 1 a 5, e só o autor mexe", async () => {
    const operator = session("operator");
    const admin = session("admin");
    const stars = (n: number) => ({ honor: n, aim: n, tactics: n, communication: n, mobility: n, stealth: n });
    let ratingId = "";
    try {
      expect((await call("operator", "rating.save", { target: admin.userId, attributes: stars(6) })).status).toBe(400);
      expect((await call("operator", "rating.save", { target: operator.userId, attributes: stars(3) })).status).toBe(400);
      const first = await call("operator", "rating.save", { target: admin.userId, attributes: JSON.stringify(stars(3)) });
      expect(first.body.ok).toBe(true);
      ratingId = first.body.rating.$id;
      const second = await call("operator", "rating.save", { target: admin.userId, attributes: stars(5) });
      expect(second.body.rating.$id, "refazer a nota não cria outra").toBe(ratingId);

      // nem o autor altera a nota direto (fugiria da escala de 1 a 5); outro operador não apaga
      expect([401, 403]).toContain((await asUser(operator.cookies, "PATCH", rowPath("skill_ratings", ratingId), { data: { attributes: JSON.stringify(stars(999)) } })).status);
      expect((await call("admin", "rating.delete", { ratingId })).status).toBe(403);
      expect((await call("operator", "rating.delete", { ratingId })).body.ok).toBe(true);
      ratingId = "";
    } finally {
      if (ratingId) await asKey("DELETE", rowPath("skill_ratings", ratingId));
    }
  });

  test("pagamentos: cada operador lê só os próprios; financeiro e admin leem todos", async () => {
    const operator = session("operator");
    const admin = session("admin");
    const mine = (await asKey("POST", rowPath("payments"), { rowId: "unique()", permissions: [`read("user:${operator.userId}")`], data: { amount: 1, status: "created", description: "[E2E] minha", operator: operator.userId } })).json;
    const theirs = (await asKey("POST", rowPath("payments"), { rowId: "unique()", permissions: [`read("user:${admin.userId}")`], data: { amount: 1, status: "created", description: "[E2E] do admin", operator: admin.userId } })).json;
    try {
      const only = `?queries[]=${encodeURIComponent(JSON.stringify({ method: "equal", attribute: "$id", values: [mine.$id, theirs.$id] }))}`;
      const listed = ((await asUser(operator.cookies, "GET", rowPath("payments") + only)).json.rows ?? []) as { $id: string }[];
      expect(listed.map((row) => row.$id)).toEqual([mine.$id]);
      expect([401, 404]).toContain((await asUser(operator.cookies, "GET", rowPath("payments", theirs.$id))).status);

      const all = ((await asUser(admin.cookies, "GET", rowPath("payments") + only)).json.rows ?? []) as { $id: string }[];
      expect(all.map((row) => row.$id).sort()).toEqual([mine.$id, theirs.$id].sort());
    } finally {
      await asKey("DELETE", rowPath("payments", mine.$id));
      await asKey("DELETE", rowPath("payments", theirs.$id));
    }
  });

  test("arquivos: operador não troca nem apaga o arquivo de outro", async () => {
    const operator = session("operator");
    const bucket = env.VITE_APPWRITE_BUCKET_ID;
    const files = ((await asKey("GET", `/storage/buckets/${bucket}/files?queries[]=${encodeURIComponent(JSON.stringify({ method: "limit", values: [100] }))}`)).json.files ?? []) as { $id: string; name: string }[];
    const foreign = files.filter((file) => /^(avatar|payment|nfe|thumbnail|receipt|goal)-/.test(file.$id) && !file.$id.endsWith(operator.userId)).slice(0, 3);
    expect(foreign.length, "o banco de desenvolvimento precisa ter arquivos de outros").toBeGreaterThan(0);
    for (const file of foreign) {
      expect([401, 403], `DELETE ${file.$id}`).toContain((await asUser(operator.cookies, "DELETE", `/storage/buckets/${bucket}/files/${file.$id}`)).status);
      expect([401, 403], `PUT ${file.$id}`).toContain((await asUser(operator.cookies, "PUT", `/storage/buckets/${bucket}/files/${file.$id}`, { name: "invadido.png" })).status);
    }
    const config = (await asKey("GET", `/storage/buckets/${bucket}`)).json;
    expect(config.fileSecurity).toBe(true);
  });

  test("público e privado: sem login nada é lido; telefone de convidado e presença são só do dono", async () => {
    const operator = session("operator");
    const admin = session("admin");

    // sem sessão: nem operadores nem arsenal (a página do QR usa a ação pública arsenal.verify)
    const anonymous = (path: string) => fetch(`${env.VITE_APPWRITE_ENDPOINT}${path}`, { headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID! } }).then(async (r) => ({ status: r.status, total: ((await r.json().catch(() => ({}))) as { total?: number }).total ?? 0 }));
    expect((await anonymous(rowPath("operators"))).status).toBeGreaterThanOrEqual(401);
    for (const table of ["arsenals", "payments", "operator_private", "visitor_private"]) {
      const result = await anonymous(rowPath(table));
      expect(result.status >= 401 || result.total === 0, `${table} visível sem login`).toBe(true);
    }
    const verify = await fetch(`${env.VITE_APPWRITE_ENDPOINT}/functions/${functionOf("arsenal.verify")}/executions`, {
      method: "POST", headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "Content-Type": "application/json" },
      body: JSON.stringify({ body: JSON.stringify({ action: "arsenal.verify", payload: { arsenalId: "naoexiste" } }), async: false, method: "POST", headers: { "content-type": "application/json" } }),
    }).then((r) => r.json() as Promise<Record<string, any>>);
    expect(verify.responseStatusCode, "o visitante consegue chamar a ação pública").toBe(404);
    const privateAction = await fetch(`${env.VITE_APPWRITE_ENDPOINT}/functions/${functionOf("operator.save")}/executions`, {
      method: "POST", headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "Content-Type": "application/json" },
      body: JSON.stringify({ body: JSON.stringify({ action: "operator.save", payload: { data: { codename: "x" } } }), async: false, method: "POST", headers: { "content-type": "application/json" } }),
    }).then((r) => r.json() as Promise<Record<string, any>>);
    expect(privateAction.responseStatusCode, "as demais ações exigem login").toBe(401);

    // presença: cada um grava a própria; a do outro não
    const mine = await call("operator", "row.create", { table: "operator_presence", rowId: operator.userId, data: { is_online: true } });
    expect(mine.body.ok, JSON.stringify(mine.body)).toBe(true);
    expect((await asUser(operator.cookies, "PATCH", rowPath("operator_presence", operator.userId), { data: { is_online: false, last_seen: new Date().toISOString() } })).status).toBe(200);
    expect([401, 403, 404]).toContain((await asUser(operator.cookies, "PATCH", rowPath("operator_presence", admin.userId), { data: { is_online: true } })).status);

    // convidado: o telefone vai para a tabela privada, que só o dono e a gestão leem
    const saved = await call("operator", "guest.save", { data: { name: "[E2E] Convidado", codename: "E2E", team: "blue", phone: "71911112222" } });
    const guestId = saved.body.guest.$id as string;
    try {
      expect((await asKey("GET", rowPath("visitors", guestId))).json.phone ?? null).toBeNull();
      expect((await asUser(operator.cookies, "GET", rowPath("visitor_private", guestId))).json.phone).toBe("71911112222");
      expect((await asUser(admin.cookies, "GET", rowPath("visitor_private", guestId))).json.phone, "o admin lê pelo cargo").toBe("71911112222");
    } finally {
      await asKey("DELETE", rowPath("visitors", guestId));
      await asKey("DELETE", rowPath("visitor_private", guestId));
      await asKey("DELETE", rowPath("operator_presence", operator.userId));
    }
  });

  test("benefícios: só o financeiro cria e apaga; o operador lê apenas o próprio e não escreve direto", async () => {
    const operator = session("operator");
    const admin = session("admin");
    const draft = (userId: string) => ({ data: { operator: userId, percent: 50, recurring: true, reason: "[E2E] benefício" } });

    expect((await call("operator", "benefit.save", draft(operator.userId))).status, "operador não concede benefício").toBe(403);
    expect([401, 403]).toContain((await asUser(operator.cookies, "POST", rowPath("benefits"), { rowId: "unique()", data: { operator: operator.userId, percent: 100, recurring: true } })).status);

    const mine = await call("admin", "benefit.save", draft(operator.userId));
    const others = await call("admin", "benefit.save", draft(admin.userId));
    expect(mine.body.ok, JSON.stringify(mine.body)).toBe(true);
    expect(others.body.ok, JSON.stringify(others.body)).toBe(true);
    const ids = [mine.body.benefit.$id, others.body.benefit.$id] as string[];
    try {
      expect((await asUser(operator.cookies, "GET", rowPath("benefits", ids[0]))).status, "o operador lê o próprio benefício").toBe(200);
      expect([401, 403, 404], "e não o de outra pessoa").toContain((await asUser(operator.cookies, "GET", rowPath("benefits", ids[1]))).status);
      expect([401, 403]).toContain((await asUser(operator.cookies, "PATCH", rowPath("benefits", ids[0]), { data: { percent: 100 } })).status);
      expect((await call("operator", "benefit.delete", { benefitId: ids[0] })).status).toBe(403);
      expect((await call("admin", "benefit.save", { data: { ...draft(operator.userId).data, percent: 0 } })).body.code).toBe("invalid_percent");
    } finally {
      for (const id of ids) await asKey("DELETE", rowPath("benefits", id));
    }
  });

  test("líder altera o próprio cronograma (descrição, data, operadores) mas não o líder nem o tipo", async () => {
    const operator = session("operator");
    const admin = session("admin");
    const schedule = (await asKey("POST", rowPath("schedules"), {
      rowId: "unique()", permissions: [],
      data: { type: "maintenance", date: new Date(Date.now() + 86400000).toISOString(), description: "[E2E] líder", status: "scheduled", leader: operator.userId, operators: [admin.userId], attended: [] },
    })).json;
    try {
      const changed = await call("operator", "schedule.update", { scheduleId: schedule.$id, data: { description: "[E2E] alterado", leader: admin.userId, type: "training" } });
      expect(changed.body.schedule).toMatchObject({ description: "[E2E] alterado", type: "maintenance" });
      expect((await call("admin", "schedule.update", { scheduleId: schedule.$id, data: { leader: admin.userId } })).body.ok).toBe(true); // a gestão pode trocar o líder
      expect((await call("operator", "schedule.update", { scheduleId: schedule.$id, data: { description: "x" } })).status).toBe(403); // e quem deixou de ser líder não altera mais
    } finally {
      await asKey("DELETE", rowPath("schedules", schedule.$id));
    }
  });
});
