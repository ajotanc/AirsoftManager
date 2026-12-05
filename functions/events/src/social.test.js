import { describe, expect, it } from 'vitest';
import { feedbackLike, tournamentRegister } from './social.js';

const fakeApi = (rows) => ({
  rows,
  get: async (table, id) => rows[table][id],
  listAll: async (table, ...queries) => Object.values(rows[table] ?? {}).filter((row) => queries.every((q) => (row[q.attribute]?.$id ?? row[q.attribute]) === q.values[0])),
  create: async (table, data) => { const row = { $id: `n${Object.keys(rows[table] ?? {}).length}`, ...data }; rows[table] = { ...rows[table], [row.$id]: row }; return row; },
  update: async (table, id, data) => { rows[table][id] = { ...rows[table][id], ...data }; return rows[table][id]; },
});

describe('feedbackLike', () => {
  it('curte e descurte só o próprio id', async () => {
    const api = fakeApi({ feedbacks: { f1: { $id: 'f1', likes: ['outro'] } } });
    expect((await feedbackLike({ api, userId: 'eu', payload: { feedbackId: 'f1' } })).body.feedback.likes).toEqual(['outro', 'eu']);
    expect((await feedbackLike({ api, userId: 'eu', payload: { feedbackId: 'f1' } })).body.feedback.likes).toEqual(['outro']);
  });
});

describe('tournamentRegister', () => {
  it('gratuito confirma; pago fica pendente', async () => {
    const api = fakeApi({ tournaments: { free: { $id: 'free', is_paid: false, status: 'open' }, paid: { $id: 'paid', is_paid: true, status: 'open' } } });
    expect((await tournamentRegister({ api, userId: 'eu', payload: { tournamentId: 'free' } })).body.registration.status).toBe('confirmed');
    expect((await tournamentRegister({ api, userId: 'eu', payload: { tournamentId: 'paid' } })).body.registration.status).toBe('pending');
  });

  it('inscrição confirmada (pagamento) não volta para pendente', async () => {
    const api = fakeApi({ tournaments: { paid: { $id: 'paid', is_paid: true, status: 'ongoing' } }, tournament_registrations: { r1: { $id: 'r1', tournament: 'paid', operator: 'eu', status: 'confirmed' } } });
    expect((await tournamentRegister({ api, userId: 'eu', payload: { tournamentId: 'paid' } })).body.registration.status).toBe('confirmed');
  });

  it('torneio fechado não aceita inscrição nova; inexistente é 404', async () => {
    const api = fakeApi({ tournaments: { t: { $id: 't', is_paid: false, status: 'ongoing' } } });
    const closed = await tournamentRegister({ api, userId: 'eu', payload: { tournamentId: 't' } });
    expect(closed.status).toBe(409);
    expect(closed.body.code).toBe('closed');
    expect((await tournamentRegister({ api: { ...api, get: async () => { throw Object.assign(new Error('x'), { status: 404 }); } }, userId: 'eu', payload: { tournamentId: 'nao' } })).status).toBe(404);
  });
});

describe('feedbackLike sem feedback', () => {
  it('é 404 (não 500)', async () => {
    const api = { get: async () => { throw Object.assign(new Error('x'), { status: 404 }); } };
    expect((await feedbackLike({ api, userId: 'eu', payload: { feedbackId: 'nao' } })).status).toBe(404);
  });
});
