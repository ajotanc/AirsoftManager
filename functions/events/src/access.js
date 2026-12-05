// Telefone dos convidados, cronograma do líder e ficha médica do evento.
import { hasCapability } from '../../shared/permissions.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const ok = (body = {}) => ({ status: 200, body: { ok: true, ...body } });
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });
const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);
const notFound = (error) => {
  if (error.status === 404) return null;
  throw error;
};

/**
 * guest.save: cria ou altera um convidado. O telefone (dado de quem não é da equipe) fica em visitor_private, que só o operador que
 * convidou e quem tem guests.manage leem. Operador comum só mexe nos próprios convidados.
 */
export async function guestSave({ api, userId, payload }) {
  const { guestId, data } = payload ?? {};
  if (!data || typeof data !== 'object') return fail(400, 'invalid_payload', 'Envie os dados do convidado.');
  const manager = await hasCapability(api, userId, 'guests.manage');

  const existing = typeof guestId === 'string' ? await api.get('visitors', guestId).catch(notFound) : null;
  const owner = existing ? idOf(existing.operator) : idOf(data.operator) ?? userId;
  if (owner !== userId && !manager) return forbidden();
  if (existing && data.operator && idOf(data.operator) !== owner && !manager) return forbidden();

  const { phone, ...rest } = data;
  const open = Object.fromEntries(Object.entries(rest).filter(([key]) => !key.startsWith('$') && ['name', 'codename', 'status', 'team', 'operator'].includes(key)));
  const permissions = [`update("user:${owner}")`, `delete("user:${owner}")`];
  const guest = existing ? await api.update('visitors', guestId, open) : await api.create('visitors', { status: true, ...open, operator: owner }, permissions, typeof guestId === 'string' ? guestId : undefined);

  if (typeof phone === 'string') {
    try {
      await api.update('visitor_private', guest.$id, { phone });
    } catch (error) {
      if (error.status !== 404) throw error;
      await api.create('visitor_private', { phone }, [`read("user:${owner}")`, ...permissions], guest.$id);
    }
  }
  return ok({ guest: { ...guest, ...(typeof phone === 'string' ? { phone } : {}) } });
}

const LEADER_FIELDS = ['description', 'date', 'operators'];
const MANAGER_FIELDS = ['type', 'description', 'date', 'operators', 'leader', 'status'];

/**
 * schedule.update: o líder do cronograma (de evento ou manutenção) altera descrição, data e operadores; quem tem schedules.manage altera tudo.
 * Cronograma finalizado só muda pela gestão.
 */
export async function scheduleUpdate({ api, userId, payload }) {
  const { scheduleId, data } = payload ?? {};
  if (typeof scheduleId !== 'string' || !data || typeof data !== 'object') return fail(400, 'invalid_payload', 'Envie o cronograma e as mudanças.');

  const schedule = await api.get('schedules', scheduleId, { method: 'select', values: ['*', 'leader.$id'] }).catch(notFound);
  if (!schedule) return fail(404, 'not_found', 'Cronograma não encontrado.');
  const manager = await hasCapability(api, userId, 'schedules.manage');
  const leader = idOf(schedule.leader) === userId;
  if (!manager && !leader) return forbidden();
  if (!manager && schedule.status !== 'scheduled') return fail(409, 'not_open', 'Este cronograma já foi finalizado ou cancelado.');

  const allowed = manager ? MANAGER_FIELDS : LEADER_FIELDS;
  const changes = Object.fromEntries(Object.entries(data).filter(([key]) => allowed.includes(key)));
  if (Object.keys(changes).length === 0) return fail(400, 'nothing_to_change', 'Nenhum campo permitido para alterar.');
  return ok({ schedule: await api.update('schedules', scheduleId, changes) });
}

const PRIVATE_KEYS = ['identity', 'blood_type', 'emergency_contact', 'emergency_contact_phone', 'allergies', 'continuous_medication', 'medication_details'];

/** event.health: dados pessoais e de saúde SÓ de quem confirmou presença no evento, para a ficha médica do organizador. */
export async function eventHealth({ api, userId, payload }) {
  const { eventId } = payload ?? {};
  if (typeof eventId !== 'string') return fail(400, 'invalid_payload', 'Envie o evento.');
  if (!(await hasCapability(api, userId, 'events.health'))) return forbidden();

  const participations = await api.listAll('participations', equal('event', eventId), { method: 'select', values: ['operator.$id'] });
  const ids = participations.map((participation) => idOf(participation.operator)).filter(Boolean);
  const people = {};
  for (const id of ids) {
    const row = await api.get('operator_private', id).catch(notFound);
    if (row) people[id] = Object.fromEntries(PRIVATE_KEYS.filter((key) => key in row).map((key) => [key, row[key]]));
  }
  return ok({ people });
}
