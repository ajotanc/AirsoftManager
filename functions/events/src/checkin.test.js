import { describe, expect, it } from 'vitest';
import { eventCheckin } from './checkin.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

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
