import { beforeEach, describe, expect, it } from 'vitest';
import { operatorManage, operatorRegister, operatorSave, paymentCreate } from './security.js';
import { ROLE_ROWS } from './test-support.js';

// api falso em memória: linhas por tabela e rótulos gravados
const fakeApi = (rows = {}) => rawFakeApi({ roles: ROLE_ROWS, ...rows });
const rawFakeApi = (rows = {}) => {
  const labels = {};
  return {
    labels,
    rows,
    get: async (table, id) => {
      const row = rows[table]?.[id];
      if (!row) throw Object.assign(new Error('not found'), { status: 404 });
      return row;
    },
    create: async (table, data, _permissions, id = `new${Object.keys(rows[table] ?? {}).length}`) => {
      rows[table] = { ...rows[table], [id]: { $id: id, ...data } };
      return rows[table][id];
    },
    update: async (table, id, data) => {
      if (!rows[table]?.[id]) throw Object.assign(new Error('not found'), { status: 404 });
      rows[table][id] = { ...rows[table][id], ...data };
      return rows[table][id];
    },
    setLabels: async (userId, value) => { labels[userId] = value; },
  };
};
const operators = (map) => Object.fromEntries(Object.entries(map).map(([id, role]) => [id, { $id: id, role, status: true }]));

describe('operatorRegister', () => {
  it('só aceita recruta ou visitante e começa desativado, ignorando papel/nota/XP do app', async () => {
    const api = fakeApi({});
    const denied = await operatorRegister({ api, userId: 'u1', payload: { role: 'admin', data: {} } });
    expect(denied.status).toBe(400);

    const ok = await operatorRegister({ api, userId: 'u1', payload: { role: 'recruit', data: { name: 'A', status: true, rating: 5, xp: 99, role: 'admin', $id: 'x' } } });
    expect(ok.body.operator).toMatchObject({ role: 'recruit', status: false, rating: 0, name: 'A' });
    expect(ok.body.operator.xp).toBeUndefined();
    expect(api.labels.u1).toEqual(['recruit']);
  });

  it('recusa quem já tem cadastro', async () => {
    const api = fakeApi({ operators: operators({ u1: 'operator' }) });
    expect((await operatorRegister({ api, userId: 'u1', payload: { role: 'recruit', data: {} } })).status).toBe(409);
  });
});

describe('operatorSave', () => {
  it('descarta papel, status, nota, cursos e XP', async () => {
    const api = fakeApi({ operators: operators({ u1: 'operator' }) });
    const { body } = await operatorSave({ api, userId: 'u1', payload: { data: { role: 'admin', status: false, rating: 5, courses: ['x'], xp: 9, codename: 'Novo' } } });
    expect(body.operator).toMatchObject({ role: 'operator', status: true, codename: 'Novo' });
    expect(body.operator.rating).toBeUndefined();
  });
});

describe('dados pessoais', () => {
  it('CPF, saúde e endereço vão para operator_private (só o dono lê); o resto fica em operators', async () => {
    const api = fakeApi({ operators: operators({ u1: 'operator' }) });
    await operatorSave({ api, userId: 'u1', payload: { data: { codename: 'Novo', identity: '123', blood_type: 'O+', phone: '71999999999' } } });

    expect(api.rows.operators.u1).toMatchObject({ codename: 'Novo', phone: '71999999999' });
    expect(api.rows.operators.u1.identity).toBeUndefined();
    expect(api.rows.operator_private.u1).toMatchObject({ identity: '123', blood_type: 'O+' });
  });

  it('o cadastro também separa os dados pessoais', async () => {
    const api = fakeApi({});
    const { body } = await operatorRegister({ api, userId: 'u1', payload: { role: 'recruit', data: { name: 'A', identity: '123' } } });
    expect(api.rows.operators.u1.identity).toBeUndefined();
    expect(body.operator.identity).toBe('123');
  });
});

describe('operatorManage', () => {
  it('operador comum é recusado', async () => {
    const api = fakeApi({ operators: operators({ u1: 'operator', u2: 'operator' }) });
    expect((await operatorManage({ api, userId: 'u1', payload: { operatorId: 'u2', data: { role: 'admin' } } })).status).toBe(403);
  });

  it('administrativo muda papéis comuns, mas não cria nem altera admin', async () => {
    const api = fakeApi({ operators: operators({ a: 'administrative', u2: 'operator', boss: 'admin' }) });
    expect((await operatorManage({ api, userId: 'a', payload: { operatorId: 'u2', data: { role: 'event' } } })).body.ok).toBe(true);
    expect(api.labels.u2).toEqual(expect.arrayContaining(['event', 'cEventsManage']));
    expect((await operatorManage({ api, userId: 'a', payload: { operatorId: 'u2', data: { role: 'admin' } } })).status).toBe(403);
    expect((await operatorManage({ api, userId: 'a', payload: { operatorId: 'boss', data: { status: false } } })).status).toBe(403);
    expect((await operatorManage({ api, userId: 'a', payload: { operatorId: 'boss', data: { role: 'operator' } } })).status).toBe(403);
  });

  it('admin cria admin; papel inexistente é recusado', async () => {
    const api = fakeApi({ operators: operators({ boss: 'admin', u2: 'operator' }) });
    expect((await operatorManage({ api, userId: 'boss', payload: { operatorId: 'u2', data: { role: 'admin' } } })).body.ok).toBe(true);
    expect((await operatorManage({ api, userId: 'boss', payload: { operatorId: 'u2', data: { role: 'rei' } } })).status).toBe(400);
  });
});

describe('paymentCreate', () => {
  const owner = (data) => ({ api: fakeApi({ operators: operators({ u1: 'operator', f: 'financial' }), goals: { g1: { $id: 'g1' } }, tournaments: { t1: { $id: 't1', is_paid: true, price: 80 }, t0: { $id: 't0', is_paid: false } } }), userId: 'u1', payload: { paymentId: 'p1', data } });
  const call = (input) => paymentCreate(input);

  beforeEach(() => { process.env.MONTHLY_FEE = '30'; });

  it('matrícula: o valor é o da mensalidade da equipe (não o que o app mandou) e nunca nasce paga', async () => {
    const { body } = await call(owner({ operator: 'u1', status: 'paid', amount: 1, category: 'enrollment', evil: 'x' }));
    expect(body.payment).toMatchObject({ amount: 30, status: 'created', category: 'enrollment' });
    expect(body.payment.evil).toBeUndefined();
  });

  it('inscrição de torneio: o valor é o preço do torneio; torneio gratuito ou inexistente é recusado', async () => {
    expect((await call(owner({ operator: 'u1', category: 'tournament_registration', tournament: 't1', amount: 1 }))).body.payment.amount).toBe(80);
    expect((await call(owner({ operator: 'u1', category: 'tournament_registration', tournament: 't0', amount: 1 }))).status).toBe(400);
    expect((await call(owner({ operator: 'u1', category: 'tournament_registration', tournament: 'nao', amount: 1 }))).status).toBe(404);
  });

  it('meta: valor positivo e meta que existe', async () => {
    expect((await call(owner({ operator: 'u1', category: 'goal', goal: 'g1', amount: 15 }))).body.payment.amount).toBe(15);
    expect((await call(owner({ operator: 'u1', category: 'goal', goal: 'g1', amount: -5 }))).status).toBe(400);
    expect((await call(owner({ operator: 'u1', category: 'goal', goal: 'g1', amount: 1e9 }))).status).toBe(400);
    expect((await call(owner({ operator: 'u1', category: 'goal', goal: 'nao', amount: 15 }))).status).toBe(404);
  });

  it('operador não cria mensalidade avulsa nem cobrança de outro', async () => {
    expect((await call(owner({ operator: 'u1', category: 'monthly_fee', amount: 30 }))).status).toBe(400);
    expect((await call(owner({ operator: 'u9', category: 'goal', goal: 'g1', amount: 10 }))).status).toBe(403);
  });

  it('financeiro cria já paga para qualquer um, com os dados que mandou', async () => {
    const api = fakeApi({ operators: operators({ f: 'financial' }) });
    const { body } = await paymentCreate({ api, userId: 'f', payload: { paymentId: 'p1', data: { operator: 'u9', status: 'paid', amount: 1, category: 'merchandise' } } });
    expect(body.payment).toMatchObject({ status: 'paid', amount: 1, category: 'merchandise' });
  });
});

describe('operatorSave sem cadastro', () => {
  it('é 404 (não 500)', async () => {
    expect((await operatorSave({ api: fakeApi({}), userId: 'fantasma', payload: { data: { codename: 'x' } } })).status).toBe(404);
  });
});
