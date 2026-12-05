import { describe, expect, it } from 'vitest';
import { rowCreate } from './ownership.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

const fakeApi = (rows = {}) => rawFakeApi({ roles: ROLE_ROWS, ...rows });
const rawFakeApi = (rows = {}) => ({
  created: [],
  get: async (table, id) => {
    const row = rows[table]?.[id];
    if (!row) throw Object.assign(new Error('not found'), { status: 404 });
    return row;
  },
  create: async function (table, data, permissions, id = 'novo') {
    this.created.push({ table, data, permissions, id });
    return { $id: id, ...data };
  },
});
const ops = { eu: { $id: 'eu', role: 'operator' }, adm: { $id: 'adm', role: 'admin' }, evt: { $id: 'evt', role: 'event' } };

describe('rowCreate', () => {
  it('cada um cadastra arsenal, loadout e veículo só em seu nome, e o dono ganha alterar/apagar', async () => {
    const api = fakeApi({ operators: ops });
    for (const [table, data] of [['arsenals', { operator: 'eu' }], ['loadouts', { operator: 'eu' }], ['vehicles', { driver: 'eu' }]]) {
      const own = await rowCreate({ api, userId: 'eu', payload: { table, rowId: 'x1', data } });
      expect(own.body.ok, table).toBe(true);
    }
    expect(api.created[0].permissions).toEqual(['update("user:eu")', 'delete("user:eu")']);

    for (const [table, data] of [['arsenals', { operator: 'outro' }], ['loadouts', { operator: 'outro' }], ['vehicles', { driver: 'outro' }]]) {
      expect((await rowCreate({ api, userId: 'eu', payload: { table, data } })).status, table).toBe(403);
    }
  });

  it('nem o admin cadastra arsenal ou veículo em nome de outro', async () => {
    const api = fakeApi({ operators: ops });
    expect((await rowCreate({ api, userId: 'adm', payload: { table: 'arsenals', data: { operator: 'eu' } } })).status).toBe(403);
  });

  it('nota e convidado não passam por aqui (têm ação própria); a presença é só da própria linha', async () => {
    const api = fakeApi({ operators: ops });
    expect((await rowCreate({ api, userId: 'eu', payload: { table: 'skill_ratings', data: { voter: 'eu', target: 'adm' } } })).status).toBe(400);
    expect((await rowCreate({ api, userId: 'eu', payload: { table: 'visitors', data: { operator: 'eu' } } })).status).toBe(400);
    expect((await rowCreate({ api, userId: 'eu', payload: { table: 'operator_presence', rowId: 'eu', data: { is_online: true } } })).body.ok).toBe(true);
    expect((await rowCreate({ api, userId: 'eu', payload: { table: 'operator_presence', rowId: 'adm', data: { is_online: true } } })).status).toBe(403);
  });

  it('carona: só o dono do veículo; pedido de carona: só em nome de quem pede', async () => {
    const api = fakeApi({ operators: ops, vehicles: { v1: { $id: 'v1', driver: 'eu' } } });
    expect((await rowCreate({ api, userId: 'eu', payload: { table: 'carpools', data: { vehicle: 'v1' } } })).body.ok).toBe(true);
    expect((await rowCreate({ api, userId: 'adm', payload: { table: 'carpools', data: { vehicle: 'v1' } } })).status).toBe(403);
    expect((await rowCreate({ api, userId: 'eu', payload: { table: 'carpool_requests', data: { requester: 'adm' } } })).status).toBe(403);
  });

  it('gestão de eventos pode inscrever outro operador; operador comum não', async () => {
    const api = fakeApi({ operators: ops });
    expect((await rowCreate({ api, userId: 'evt', payload: { table: 'participations', data: { operator: 'eu' } } })).body.ok).toBe(true);
    expect((await rowCreate({ api, userId: 'eu', payload: { table: 'participations', data: { operator: 'adm' } } })).status).toBe(403);
  });

  it('recusa tabela fora da lista (a função não vira porta para escrever em qualquer tabela)', async () => {
    expect((await rowCreate({ api: fakeApi({ operators: ops }), userId: 'adm', payload: { table: 'payments', data: {} } })).status).toBe(400);
  });
});
