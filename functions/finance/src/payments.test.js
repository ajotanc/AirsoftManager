import { beforeEach, describe, expect, it } from 'vitest';
import { paymentCreate } from './payments.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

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
