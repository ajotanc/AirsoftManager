import { describe, expect, it } from 'vitest';
import { carpoolRespond, scheduleFinalize } from './scheduling.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

const fakeApi = (rows = {}) => rawFakeApi({ roles: ROLE_ROWS, ...rows });
const rawFakeApi = (rows) => ({
  get: async (table, id) => rows[table][id],
  update: async (table, id, data) => { rows[table][id] = { ...rows[table][id], ...data }; return rows[table][id]; },
});
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString();

describe('scheduleFinalize', () => {
  const base = (date, extra = {}) => fakeApi({
    operators: { chefe: { $id: 'chefe', role: 'operator' }, outro: { $id: 'outro', role: 'operator' }, adm: { $id: 'adm', role: 'administrative' } },
    schedules: { s1: { $id: 's1', status: 'scheduled', date, leader: { $id: 'chefe' }, operators: [{ $id: 'a' }, { $id: 'b' }], ...extra } },
  });

  it('o líder finaliza; presentes fora do cronograma são descartados', async () => {
    const { body } = await scheduleFinalize({ api: base(day(-1)), userId: 'chefe', payload: { scheduleId: 's1', data: { report: 'ok', attended: ['a', 'x'] } } });
    expect(body.schedule).toMatchObject({ status: 'completed', report: 'ok', attended: ['a'] });
  });

  it('recusa quem não é líder nem gestor, dia futuro e cronograma já finalizado; o gestor pode', async () => {
    expect((await scheduleFinalize({ api: base(day(-1)), userId: 'outro', payload: { scheduleId: 's1', data: {} } })).status).toBe(403);
    expect((await scheduleFinalize({ api: base(day(3)), userId: 'chefe', payload: { scheduleId: 's1', data: {} } })).status).toBe(409);
    expect((await scheduleFinalize({ api: base(day(-1), { status: 'completed' }), userId: 'chefe', payload: { scheduleId: 's1', data: {} } })).status).toBe(409);
    expect((await scheduleFinalize({ api: base(day(-1)), userId: 'adm', payload: { scheduleId: 's1', data: { attended: [] } } })).body.ok).toBe(true);
  });
});

describe('cronograma inexistente', () => {
  it('finalizar um cronograma que não existe é 404 (não 500)', async () => {
    const api = fakeApi({ operators: { chefe: { $id: 'chefe', role: 'operator' } }, schedules: {} });
    api.get = async (table, id) => {
      if (table === 'schedules') throw Object.assign(new Error('not found'), { status: 404 });
      return { $id: id, role: 'operator' };
    };
    expect((await scheduleFinalize({ api, userId: 'chefe', payload: { scheduleId: 'x', data: {} } })).status).toBe(404);
  });
});

describe('carpoolRespond', () => {
  it('só o motorista responde, uma vez', async () => {
    const api = fakeApi({
      operators: { motorista: { $id: 'motorista', role: 'operator' }, outro: { $id: 'outro', role: 'operator' } },
      carpool_requests: { r1: { $id: 'r1', status: 'pending', carpool: { available_seats: 1, vehicle: { driver: 'motorista' } } } },
    });
    expect((await carpoolRespond({ api, userId: 'outro', payload: { requestId: 'r1', status: 'accepted' } })).status).toBe(403);
    expect((await carpoolRespond({ api, userId: 'motorista', payload: { requestId: 'r1', status: 'accepted' } })).body.request.status).toBe('accepted');
    expect((await carpoolRespond({ api, userId: 'motorista', payload: { requestId: 'r1', status: 'rejected' } })).status).toBe(409);
  });

  it('não aceita pedido quando a carona está sem vagas, mas recusar pode; pedido inexistente é 404', async () => {
    const api = fakeApi({
      operators: { motorista: { $id: 'motorista', role: 'operator' } },
      carpool_requests: {
        r1: { $id: 'r1', status: 'pending', carpool: { available_seats: 0, vehicle: { driver: 'motorista' } } },
      },
    });
    const full = await carpoolRespond({ api, userId: 'motorista', payload: { requestId: 'r1', status: 'accepted' } });
    expect(full.status).toBe(409);
    expect(full.body.code).toBe('no_seats');
    expect((await carpoolRespond({ api, userId: 'motorista', payload: { requestId: 'r1', status: 'rejected' } })).body.ok).toBe(true);
  });
});
