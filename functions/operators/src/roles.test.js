import { describe, expect, it } from 'vitest';
import { roleDelete, roleSave } from './roles.js';
import { hasCapability, isSubset, labelsFor, roleCapabilities, whoIs } from '../../shared/permissions.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

// api falso em memória; listAll aplica só os filtros "equal"
const fakeApi = (extra = {}) => {
  const rows = structuredClone({
    roles: ROLE_ROWS,
    operators: { boss: { $id: 'boss', role: 'admin' }, adm: { $id: 'adm', role: 'administrative' }, m1: { $id: 'm1', role: 'media' }, m2: { $id: 'm2', role: 'media' }, eu: { $id: 'eu', role: 'operator' } },
    ...extra,
  });
  const labels = {};
  const notFound = () => Object.assign(new Error('not found'), { status: 404 });
  return {
    rows,
    labels,
    get: async (table, id) => {
      if (!rows[table]?.[id]) throw notFound();
      return rows[table][id];
    },
    listAll: async (table, ...queries) => Object.values(rows[table] ?? {}).filter((row) => queries.filter((q) => q.method === 'equal').every((q) => row[q.attribute] === q.values[0])),
    create: async (table, data, _permissions, id) => { rows[table] = { ...rows[table], [id]: { $id: id, ...data } }; return rows[table][id]; },
    update: async (table, id, data) => { rows[table][id] = { ...rows[table][id], ...data }; return rows[table][id]; },
    remove: async (table, id) => { delete rows[table][id]; },
    setLabels: async (userId, value) => { labels[userId] = value; },
  };
};

describe('capacidades de quem pergunta', () => {
  it('lê as capacidades do cargo na tabela; Administrador travado tem todas; cargo desconhecido não tem nenhuma', async () => {
    const api = fakeApi({ operators: { boss: { $id: 'boss', role: 'admin' }, x: { $id: 'x', role: 'sumiu' }, m: { $id: 'm', role: 'media' } } });
    expect(await hasCapability(api, 'm', 'events.manage')).toBe(true);
    expect(await hasCapability(api, 'm', 'finance.manage')).toBe(false);
    expect(await hasCapability(api, 'boss', 'roles.manage')).toBe(true);
    expect((await whoIs(api, 'x')).capabilities.size).toBe(0);
    expect((await whoIs(api, 'fantasma')).exists).toBe(false);
    // mesmo que alguém esvazie a linha do Administrador, ele continua com tudo
    api.rows.roles.admin.capabilities = [];
    expect(roleCapabilities(api.rows.roles.admin)).toHaveLength(18);
  });

  it('subconjunto e rótulos da conta', () => {
    expect(isSubset(new Set(['a']), new Set(['a', 'b']))).toBe(true);
    expect(isSubset(new Set(['a', 'c']), new Set(['a', 'b']))).toBe(false);
    expect(labelsFor('media', ['events.view', 'events.manage'])).toEqual(['media', 'cEventsView', 'cEventsManage']);
    // chave com "_" não vira rótulo (o Appwrite só aceita letras e números)
    expect(labelsFor('gestao_midia', ['events.view'])).toEqual(['cEventsView']);
  });
});

describe('roleSave', () => {
  it('só quem tem roles.manage cria ou edita cargo', async () => {
    const api = fakeApi();
    expect((await roleSave({ api, userId: 'adm', payload: { key: 'novo', name: 'Novo', capabilities: [] } })).status).toBe(403);
    expect((await roleSave({ api, userId: 'eu', payload: { key: 'novo', name: 'Novo', capabilities: [] } })).status).toBe(403);
  });

  it('cria um cargo novo, ignora capacidade que não existe e valida a chave e o nome', async () => {
    const api = fakeApi();
    const { body } = await roleSave({ api, userId: 'boss', payload: { key: 'locutor', name: ' Locutor ', description: 'Narra', capabilities: ['events.view', 'hackear', 'events.view'] } });
    expect(body.role).toMatchObject({ $id: 'locutor', name: 'Locutor', capabilities: ['events.view'], system: false, locked: false });
    expect((await roleSave({ api, userId: 'boss', payload: { key: 'Locutor Dois', name: 'X', capabilities: [] } })).status).toBe(400);
    expect((await roleSave({ api, userId: 'boss', payload: { key: 'ok', name: '  ', capabilities: [] } })).status).toBe(400);
  });

  it('editar o cargo atualiza os rótulos de todos que o têm', async () => {
    const api = fakeApi();
    const { body } = await roleSave({ api, userId: 'boss', payload: { key: 'media', name: 'Comunicação', capabilities: ['events.view', 'events.manage', 'operators.view'] } });
    expect(body.updated).toBe(2);
    for (const id of ['m1', 'm2']) expect(api.labels[id]).toEqual(['media', 'cEventsView', 'cEventsManage', 'cOperatorsView']);
    expect(api.labels.eu).toBeUndefined();
  });

  it('o Administrador não se edita; ninguém concede o que não tem', async () => {
    const api = fakeApi();
    expect((await roleSave({ api, userId: 'boss', payload: { key: 'admin', name: 'Admin', capabilities: [] } })).status).toBe(409);

    // dá roles.manage a um cargo comum; quem o tem só concede o que ele mesmo tem
    await roleSave({ api, userId: 'boss', payload: { key: 'media', name: 'M', capabilities: ['events.view', 'roles.manage'] } });
    const greedy = await roleSave({ api, userId: 'm1', payload: { key: 'novo', name: 'Novo', capabilities: ['events.view', 'finance.manage'] } });
    expect(greedy.status).toBe(403);
    expect((await roleSave({ api, userId: 'm1', payload: { key: 'novo', name: 'Novo', capabilities: ['events.view'] } })).body.ok).toBe(true);
    // e não edita um cargo que tem capacidade acima da dele
    expect((await roleSave({ api, userId: 'm1', payload: { key: 'administrative', name: 'X', capabilities: [] } })).status).toBe(403);
  });
});

describe('roleDelete', () => {
  it('apaga cargo livre; recusa o do sistema, o travado e o que está em uso', async () => {
    const api = fakeApi();
    await roleSave({ api, userId: 'boss', payload: { key: 'locutor', name: 'Locutor', capabilities: [] } });
    expect((await roleDelete({ api, userId: 'adm', payload: { key: 'locutor' } })).status).toBe(403);
    expect((await roleDelete({ api, userId: 'boss', payload: { key: 'locutor' } })).body.ok).toBe(true);
    expect(api.rows.roles.locutor).toBeUndefined();

    for (const key of ['admin', 'operator', 'recruit', 'visitor']) expect((await roleDelete({ api, userId: 'boss', payload: { key } })).status, key).toBe(409);
    const inUse = await roleDelete({ api, userId: 'boss', payload: { key: 'media' } });
    expect(inUse.status).toBe(409);
    expect(inUse.body.message).toContain('2 operador');
    expect((await roleDelete({ api, userId: 'boss', payload: { key: 'nao_existe' } })).status).toBe(404);
  });
});
