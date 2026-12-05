import { describe, expect, it } from 'vitest';
import { arsenalVerify, ratingDelete, ratingSave, SKILL_FIELDS } from './access.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

// api falso em memória; listAll aplica só os filtros "equal"
const fakeApi = (rows = {}) => rawFakeApi({ roles: ROLE_ROWS, ...rows });
const rawFakeApi = (initial = {}) => {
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
    remove: async (table, id) => { delete rows[table][id]; },
  };
};
const operators = { eu: { $id: 'eu', role: 'operator' }, ele: { $id: 'ele', role: 'operator' }, adm: { $id: 'adm', role: 'administrative' }, boss: { $id: 'boss', role: 'admin' }, evt: { $id: 'evt', role: 'event' }, nada: { $id: 'nada', role: 'media' } };
const stars = (n) => Object.fromEntries(SKILL_FIELDS.map((field) => [field, n]));

describe('ratingSave', () => {
  it('uma nota por par: avaliar de novo refaz a nota em vez de criar outra', async () => {
    const api = fakeApi({ operators });
    await ratingSave({ api, userId: 'eu', payload: { target: 'ele', attributes: stars(3) } });
    const second = await ratingSave({ api, userId: 'eu', payload: { target: 'ele', attributes: JSON.stringify(stars(5)) } });

    expect(Object.keys(api.rows.skill_ratings)).toHaveLength(1);
    expect(JSON.parse(second.body.rating.attributes).honor).toBe(5);
    expect(second.body.rating.voter).toBe('eu');
  });

  it('recusa nota fora de 1 a 5, habilidade faltando, decimal, a si mesmo e alvo inexistente', async () => {
    const api = fakeApi({ operators });
    const bad = (attributes, target = 'ele') => ratingSave({ api, userId: 'eu', payload: { target, attributes } });
    expect((await bad(stars(6))).status).toBe(400);
    expect((await bad(stars(0))).status).toBe(400);
    expect((await bad({ ...stars(3), honor: 4.5 })).status).toBe(400);
    expect((await bad({ honor: 5 })).status).toBe(400);
    expect((await bad(stars(3), 'eu')).status).toBe(400);
    expect((await bad(stars(3), 'fantasma')).status).toBe(404);
  });

  it('só o votante retira a própria nota', async () => {
    const api = fakeApi({ operators });
    const { body } = await ratingSave({ api, userId: 'eu', payload: { target: 'ele', attributes: stars(4) } });
    expect((await ratingDelete({ api, userId: 'ele', payload: { ratingId: body.rating.$id } })).status).toBe(403);
    expect((await ratingDelete({ api, userId: 'eu', payload: { ratingId: body.rating.$id } })).body.ok).toBe(true);
    expect(api.rows.skill_ratings).toEqual({});
  });
});

describe('arsenalVerify', () => {
  it('devolve só o necessário (sem o id do dono nem outros dados)', async () => {
    const api = fakeApi({ arsenals: { a1: { $id: 'a1', name: 'M4', type: 1, fps: 350, joule: 1.2, invoice: 'SN1', secret: 'x', operator: { codename: 'Ajota', phone: '71999999999', identity: '1' } } } });
    const { body } = await arsenalVerify({ api, payload: { arsenalId: 'a1' } });
    expect(body.weapon).toEqual({ name: 'M4', type: 1, fps: 350, joule: 1.2, invoice: 'SN1', operator: { codename: 'Ajota', phone: '71999999999' } });
    expect((await arsenalVerify({ api, payload: { arsenalId: 'nao' } })).status).toBe(404);
  });
});
