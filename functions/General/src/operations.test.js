import { describe, expect, it } from 'vitest';
import { eventCheckin, paymentSettle } from './operations.js';
import { ROLE_ROWS } from './test-support.js';

// api falso em memória: listAll aplica só os filtros "equal"; as listas que não existem vêm vazias
const fakeApi = (rows = {}) => rawFakeApi({ roles: ROLE_ROWS, ...rows });
const rawFakeApi = (initial) => {
  const rows = structuredClone(initial);
  let counter = 0;
  const notFound = () => Object.assign(new Error('not found'), { status: 404 });
  return {
    rows,
    get: async (table, id) => {
      if (!rows[table]?.[id]) throw notFound();
      return rows[table][id];
    },
    listAll: async (table, ...queries) =>
      Object.values(rows[table] ?? {}).filter((row) => queries.filter((q) => q.method === 'equal').every((q) => (row[q.attribute]?.$id ?? row[q.attribute]) === q.values[0])),
    create: async (table, data, _permissions, id) => {
      const row = { $id: id ?? `n${++counter}`, ...data };
      rows[table] = { ...rows[table], [row.$id]: row };
      return row;
    },
    update: async (table, id, data) => {
      if (!rows[table]?.[id]) throw notFound();
      rows[table][id] = { ...rows[table][id], ...data };
      return rows[table][id];
    },
    setLabels: async () => {},
  };
};

const base = () => ({
  operators: { adm: { $id: 'adm', role: 'administrative' }, fin: { $id: 'fin', role: 'financial' }, eu: { $id: 'eu', role: 'recruit', status: false }, ele: { $id: 'ele', role: 'operator' } },
  events: { e1: { $id: 'e1', types: [1] } },
  participations: { p1: { $id: 'p1', event: 'e1', operator: 'ele', checked_in: false } },
});

describe('eventCheckin', () => {
  it('só administrativo/admin confirma; confirmar de novo não dá XP outra vez', async () => {
    const api = fakeApi(base());
    expect((await eventCheckin({ api, userId: 'ele', payload: { eventId: 'e1', operatorId: 'ele' } })).status).toBe(403);

    const first = await eventCheckin({ api, userId: 'adm', payload: { eventId: 'e1', operatorId: 'ele' } });
    expect(first.body.alreadyCheckedIn).toBe(false);
    const xpAfterFirst = api.rows.operator_progress.ele.xp;
    expect(xpAfterFirst).toBeGreaterThan(0);

    const second = await eventCheckin({ api, userId: 'adm', payload: { eventId: 'e1', operatorId: 'ele' } });
    expect(second.body).toMatchObject({ alreadyCheckedIn: true, xp: 0 });
    expect(api.rows.operator_progress.ele.xp).toBe(xpAfterFirst);
  });

  it('operador que não confirmou presença não faz check-in', async () => {
    const api = fakeApi(base());
    expect((await eventCheckin({ api, userId: 'adm', payload: { eventId: 'e1', operatorId: 'eu' } })).status).toBe(404);
  });
});

describe('paymentSettle', () => {
  const withPayment = (extra = {}) => ({
    ...base(),
    payments: { pay1: { $id: 'pay1', status: 'pending', amount: 50, category: 'enrollment', description: 'Matrícula', reference: '11/2026', operator: { $id: 'eu' }, ...extra } },
  });

  it('só financeiro/admin confirma', async () => {
    const api = fakeApi(withPayment());
    expect((await paymentSettle({ api, userId: 'ele', payload: { paymentId: 'pay1' } })).status).toBe(403);
    expect(api.rows.payments.pay1.status).toBe('pending');
  });

  it('confirma, lança no caixa uma vez, dá XP uma vez e ativa a matrícula; repetir não duplica nada', async () => {
    const api = fakeApi(withPayment());
    const first = await paymentSettle({ api, userId: 'fin', payload: { paymentId: 'pay1' } });
    expect(first.body).toMatchObject({ ok: true, alreadySettled: false, status: 'paid' });
    expect(api.rows.payments.pay1.status).toBe('paid');
    expect(Object.keys(api.rows.cashflow)).toHaveLength(1);
    expect(api.rows.operators.eu).toMatchObject({ status: true, role: 'operator' });
    const xp = api.rows.operator_progress.eu.xp;
    expect(xp).toBeGreaterThan(0);

    const again = await paymentSettle({ api, userId: 'fin', payload: { paymentId: 'pay1' } });
    expect(again.body).toMatchObject({ alreadySettled: true, xp: 0 });
    expect(Object.keys(api.rows.cashflow)).toHaveLength(1);
    expect(api.rows.operator_progress.eu.xp).toBe(xp);
  });

  it('a meta é a soma dos pagamentos pagos dela (recalculada): repetir a confirmação não soma de novo', async () => {
    const api = fakeApi({
      ...withPayment({ category: 'goal', goal: { $id: 'g1' } }),
      goals: { g1: { $id: 'g1', current_amount: 100 } },
    });
    api.rows.payments.antigo = { $id: 'antigo', status: 'paid', amount: 100, goal: 'g1', operator: 'ele' };

    await paymentSettle({ api, userId: 'fin', payload: { paymentId: 'pay1' } });
    expect(api.rows.goals.g1.current_amount).toBe(150);
    await paymentSettle({ api, userId: 'fin', payload: { paymentId: 'pay1' } });
    expect(api.rows.goals.g1.current_amount).toBe(150);
  });

  it('retoma uma confirmação interrompida: o caixa já existia, mas a meta ficou desatualizada', async () => {
    const api = fakeApi({
      ...withPayment({ category: 'goal', goal: { $id: 'g1' }, status: 'paid' }),
      goals: { g1: { $id: 'g1', current_amount: 0 } },
      cashflow: { c1: { $id: 'c1', payment: 'pay1' } },
    });
    const again = await paymentSettle({ api, userId: 'fin', payload: { paymentId: 'pay1' } });
    expect(again.body.alreadySettled).toBe(true);
    expect(api.rows.goals.g1.current_amount).toBe(50);
  });
});
