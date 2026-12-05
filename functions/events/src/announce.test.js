import { describe, expect, it } from 'vitest';
import { scheduleAnnounce, tournamentAnnounce } from './announce.js';
import { carpoolRespond } from './scheduling.js';
import { byId, memoryApi } from '../../shared/test-support.js';

const person = ($id, role = 'operator') => ({ $id, role, status: true });
const noPush = async () => false;
const who = (api) => api.sent().map((n) => n.operator).sort();

describe('schedule.announce', () => {
  const setup = () => memoryApi({ operators: byId(person('lider'), person('a'), person('adm', 'admin'), person('x')), schedules: byId({ $id: 's1', status: 'scheduled', leader: 'lider', operators: ['a', 'lider'], date: '2026-12-20T12:00:00Z' }) });

  it('avisa escalados e líder uma vez por data, menos quem salvou', async () => {
    const api = setup();
    await scheduleAnnounce({ api, userId: 'lider', payload: { scheduleId: 's1' } }, noPush);
    await scheduleAnnounce({ api, userId: 'adm', payload: { scheduleId: 's1' } }, noPush);
    expect(who(api)).toEqual(['a', 'lider']);
  });

  it('quem não lidera nem gere é recusado', async () => {
    expect((await scheduleAnnounce({ api: setup(), userId: 'x', payload: { scheduleId: 's1' } }, noPush)).status).toBe(403);
  });
});

describe('tournament.announce', () => {
  const setup = (status) => memoryApi({ operators: byId(person('adm', 'admin'), person('a'), person('v', 'visitor')), tournaments: byId({ $id: 't1', name: 'Copa', status }) });

  it('só com inscrições abertas, sem visitante', async () => {
    const api = setup('open');
    await tournamentAnnounce({ api, userId: 'adm', payload: { tournamentId: 't1' } }, noPush);
    expect(who(api)).toEqual(['a', 'adm']);
    expect((await tournamentAnnounce({ api: setup('finished'), userId: 'adm', payload: { tournamentId: 't1' } }, noPush)).status).toBe(409);
    expect((await tournamentAnnounce({ api: setup('open'), userId: 'a', payload: { tournamentId: 't1' } }, noPush)).status).toBe(403);
  });
});

describe('resposta de carona', () => {
  it('avisa quem pediu', async () => {
    const api = memoryApi({ operators: byId(person('motorista'), person('a')), carpool_requests: byId({ $id: 'r1', status: 'pending', requester: 'a', carpool: { $id: 'c1', available_seats: 2, vehicle: { driver: 'motorista' }, event: { $id: 'e1' } } }) });
    await carpoolRespond({ api, userId: 'motorista', payload: { requestId: 'r1', status: 'accepted' } });
    expect(api.sent()[0]).toMatchObject({ operator: 'a', title: 'Carona confirmada 🚗', url: '/events/e1' });
  });
});
