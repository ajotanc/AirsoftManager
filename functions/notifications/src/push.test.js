import { describe, expect, it } from 'vitest';
import { birthdays, broadcastNotify, isPushEndpoint, pushSubscribe, pushUnsubscribe } from './push.js';
import { eventAnnounce } from '../../events/src/announce.js';
import { notify } from '../../shared/notify.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';

const fakeApi = (tables) => {
  const db = { roles: Object.values(ROLE_ROWS), notifications: [], push_subscriptions: [], ...tables };
  const missing = () => Object.assign(new Error('não encontrado'), { status: 404 });
  return {
    db,
    listAll: async (table, ...queries) => (db[table] ?? []).filter((row) => queries.every((q) => q.method !== 'equal' || q.values.includes(row[q.attribute]))),
    get: async (table, id) => (db[table] ?? []).find((row) => row.$id === id) ?? Promise.reject(missing()),
    create: async (table, data, permissions, rowId) => {
      if (rowId !== 'unique()' && db[table].some((row) => row.$id === rowId)) throw Object.assign(new Error('duplicado'), { status: 409 });
      db[table].push({ $id: rowId === 'unique()' ? `r${db[table].length}` : rowId, ...data, permissions });
    },
    update: async (table, id, data) => Object.assign(db[table].find((row) => row.$id === id), data),
    remove: async (table, id) => { db[table] = db[table].filter((row) => row.$id !== id); },
  };
};

const operators = [
  { $id: 'admin', status: true, role: 'admin', codename: 'ADM', birth_date: '1990-01-01T03:00:00.000+00:00' },
  { $id: 'ana', status: true, role: 'operator', codename: 'ANA', birth_date: '1995-12-04T03:00:00.000+00:00' },
  { $id: 'visit', status: true, role: 'visitor', codename: 'VIS' },
  { $id: 'off', status: false, role: 'operator', codename: 'OFF', birth_date: '1995-12-04T03:00:00.000+00:00' },
];

const sender = () => {
  const calls = [];
  const send = async (subscription, data) => { calls.push({ subscription, data }); return true; };
  return { calls, send };
};

describe('notificações', () => {
  it('só aceita endereços dos serviços de push', () => {
    expect(isPushEndpoint(ENDPOINT)).toBe(true);
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.com/x', 'https://fcm.googleapis.com.evil.com/x', 'https://fcm.googleapis.com:8080/x', 'x', null])
      expect(isPushEndpoint(bad)).toBe(false);
  });

  it('avisa só os ativos, com a linha lida apenas pelo dono, e não repete a mesma chave', async () => {
    const api = fakeApi({ operators, push_subscriptions: [{ $id: 's1', operator: 'ana', endpoint: ENDPOINT }] });
    const { calls, send } = sender();
    const message = { title: 't', body: 'b', key: 'k' };
    expect(await notify(api, ['ana', 'off'], message, send)).toEqual({ notified: 1, pushed: 1 });
    expect(await notify(api, ['ana'], message, send)).toEqual({ notified: 0, pushed: 0 });
    expect(api.db.notifications).toHaveLength(1);
    expect(api.db.notifications[0].permissions).toContain('read("user:ana")');
    expect(calls).toHaveLength(1);
  });

  it('apaga a inscrição que o navegador cancelou', async () => {
    const api = fakeApi({ operators, push_subscriptions: [{ $id: 's1', operator: { $id: 'ana' }, endpoint: ENDPOINT }] });
    await notify(api, ['ana'], { title: 't', body: 'b' }, async () => { throw Object.assign(new Error('gone'), { statusCode: 410 }); });
    expect(api.db.push_subscriptions).toHaveLength(0);
    expect(api.db.notifications).toHaveLength(1);
  });

  it('inscreve o aparelho e só o dono cancela', async () => {
    const api = fakeApi({ operators });
    const payload = { endpoint: ENDPOINT, keys: { p256dh: 'p', auth: 'a' } };
    expect((await pushSubscribe({ api, userId: 'ana', payload })).status).toBe(200);
    await pushSubscribe({ api, userId: 'visit', payload });
    expect(api.db.push_subscriptions.map((row) => row.operator)).toEqual(['visit']);
    await pushUnsubscribe({ api, userId: 'ana', payload });
    expect(api.db.push_subscriptions).toHaveLength(1);
    await pushUnsubscribe({ api, userId: 'visit', payload });
    expect(api.db.push_subscriptions).toHaveLength(0);
    expect((await pushSubscribe({ api, userId: 'ana', payload: { endpoint: 'https://evil.com', keys: payload.keys } })).status).toBe(400);
  });

  it('evento novo: exige permissão e deixa o visitante de fora quando o evento não o aceita', async () => {
    const api = fakeApi({ operators, events: [{ $id: 'e1', title: 'Jogo', allow_visitors: false, is_finished: false }] });
    const { send } = sender();
    expect((await eventAnnounce({ api, userId: 'ana', payload: { eventId: 'e1' } }, send)).status).toBe(403);
    expect((await eventAnnounce({ api, userId: 'admin', payload: { eventId: 'e1' } }, send)).body.notified).toBe(2);
    expect(api.db.notifications.map((row) => row.operator).sort()).toEqual(['admin', 'ana']);
  });

  it('comunicado: valida permissão, tamanho e endereço interno', async () => {
    const api = fakeApi({ operators });
    const { send } = sender();
    const call = (userId, payload) => broadcastNotify({ api, userId, payload }, send);
    expect((await call('ana', { title: 't', body: 'b' })).status).toBe(403);
    expect((await call('admin', { title: 't', body: 'x'.repeat(301) })).status).toBe(400);
    expect((await call('admin', { title: 't', body: 'b', url: '//evil.com' })).status).toBe(400);
    expect((await call('admin', { title: 't', body: 'b' })).body.notified).toBe(3);
  });

  it('aniversário: um aviso para quem faz anos e outro para o resto, sem repetir no mesmo dia', async () => {
    const api = fakeApi({ operators });
    const options = { now: new Date('2026-12-04T11:00:00Z'), send: sender().send };
    expect(await birthdays(api, options)).toEqual({ birthdays: 1 });
    await birthdays(api, options);
    expect(api.db.notifications.map((row) => row.operator).sort()).toEqual(['admin', 'ana', 'visit']);
    expect(api.db.notifications.find((row) => row.operator === 'ana').title).toContain('Feliz aniversário');
  });
});
