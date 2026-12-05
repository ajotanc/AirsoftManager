import { describe, expect, it } from 'vitest';
import { start, submit } from './school.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

const fakeApi = (operators) => ({
  get: async (table, id) => {
    const row = table === 'roles' ? ROLE_ROWS[id] : operators[id];
    if (!row) throw Object.assign(new Error('not found'), { status: 404 });
    return row;
  },
  listAll: async () => [],
});

describe('escola: só quem tem school.view', () => {
  const operators = { op: { $id: 'op', role: 'operator' }, rec: { $id: 'rec', role: 'recruit' }, vis: { $id: 'vis', role: 'visitor' }, adm: { $id: 'adm', role: 'administrative' } };

  it('recruta e visitante são recusados ao iniciar e ao enviar a prova', async () => {
    for (const userId of ['rec', 'vis']) {
      expect((await start({ api: fakeApi(operators), userId, payload: { mode: 'recovery' } })).status, `start ${userId}`).toBe(403);
      expect((await submit({ api: fakeApi(operators), userId, payload: { examId: 'e', answers: {} } })).status, `submit ${userId}`).toBe(403);
    }
  });

  it('operador e cargos de gestão passam da porta (o resto das regras segue valendo)', async () => {
    for (const userId of ['op', 'adm']) {
      expect((await start({ api: fakeApi(operators), userId, payload: { mode: 'invalido' } })).status, userId).toBe(400);
    }
  });
});
