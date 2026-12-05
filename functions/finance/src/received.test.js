import { describe, expect, it } from 'vitest';
import { paymentCreate, paymentReceipt } from './payments.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

const fakeApi = (tables) => {
  const rows = { roles: ROLE_ROWS, notifications: {}, push_subscriptions: {}, ...tables };
  return {
    rows,
    get: async (table, id) => {
      const row = rows[table]?.[id];
      if (!row) throw Object.assign(new Error('not found'), { status: 404 });
      return row;
    },
    listAll: async (table, ...queries) => Object.values(rows[table] ?? {}).filter((row) => queries.every((q) => q.method !== 'equal' || q.values.includes(row[q.attribute]))),
    create: async (table, data, _permissions, id) => {
      const key = !id || id === 'unique()' ? `n${Object.keys(rows[table] ?? {}).length}` : id;
      rows[table] = { ...rows[table], [key]: { $id: key, ...data } };
      return rows[table][key];
    },
    update: async (table, id, data) => (rows[table][id] = { ...rows[table][id], ...data }),
  };
};

const operator = (id, role, status = true) => [id, { $id: id, role, status, codename: id.toUpperCase() }];
const team = () => Object.fromEntries([operator('fulano', 'operator'), operator('adm', 'admin'), operator('fin', 'financial'), operator('outro', 'operator'), operator('velho', 'financial', false)]);
const sent = (api) => Object.values(api.rows.notifications);
const noPush = async () => false;

describe('aviso de pagamento ao financeiro', () => {
  it('comprovante da mensalidade avisa Administrador e Financeiro ativos, e a cada reenvio', async () => {
    const api = fakeApi({ operators: team(), payments: { p1: { $id: 'p1', operator: 'fulano', status: 'created', category: 'monthly_fee', reference: '12/2026' } } });
    const input = { api, userId: 'fulano', payload: { paymentId: 'p1', receiptUrl: 'u' } };
    await paymentReceipt(input, noPush);
    expect(sent(api).map((n) => n.operator).sort()).toEqual(['adm', 'fin']);
    expect(sent(api)[0].body).toBe('FULANO efetuou o pagamento da mensalidade 12/2026.');
    await paymentReceipt(input, noPush);
    expect(sent(api)).toHaveLength(4);
  });

  it('contribuição com comprovante diz o nome da meta; quem paga não avisa a si mesmo', async () => {
    const api = fakeApi({ operators: team(), goals: { g1: { $id: 'g1', title: 'Patches' } } });
    await paymentCreate({ api, userId: 'fin', payload: { paymentId: 'p2', data: { operator: 'fin', category: 'goal', goal: 'g1', amount: 10, status: 'pending', receipt_url: 'u' } } }, noPush);
    expect(sent(api).map((n) => n.operator)).toEqual(['adm']);
    expect(sent(api)[0].body).toBe('FIN efetuou o pagamento da meta Patches.');
  });

  it('cobrança sem comprovante ou lançada pelo financeiro para outra pessoa não avisa', async () => {
    const api = fakeApi({ operators: team() });
    await paymentCreate({ api, userId: 'fulano', payload: { paymentId: 'p3', data: { operator: 'fulano', category: 'enrollment', status: 'created' } } }, noPush);
    await paymentCreate({ api, userId: 'fin', payload: { paymentId: 'p4', data: { operator: 'fulano', category: 'monthly_fee', amount: 30, status: 'paid', receipt_url: 'u' } } }, noPush);
    expect(sent(api)).toEqual([]);
  });
});
