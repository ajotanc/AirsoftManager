// Presença nos eventos: dá XP, então só quem tem a capacidade confirma e cada fato vale uma única vez.
import { XP_GUEST_CHECKIN, xpForEventTypes } from '../../shared/badges-rules.js';
import { grantXp, syncBadges } from '../../shared/progress.js';
import { hasCapability } from '../../shared/permissions.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });

/** event.checkin: confirma a presença do operador no evento e dá o XP do tipo do evento (uma vez só). */
export async function eventCheckin({ api, userId, payload }) {
  const { eventId, operatorId } = payload ?? {};
  if (typeof eventId !== 'string' || typeof operatorId !== 'string') return fail(400, 'invalid_payload', 'Envie o evento e o operador.');
  if (!(await hasCapability(api, userId, 'events.checkin'))) return forbidden();

  const [event, participations] = await Promise.all([
    api.get('events', eventId),
    api.listAll('participations', equal('event', eventId), equal('operator', operatorId)),
  ]);
  const participation = participations[0];
  if (!participation) return fail(404, 'not_participating', 'Este operador não confirmou presença neste evento.');
  if (participation.checked_in) return { status: 200, body: { ok: true, alreadyCheckedIn: true, xp: 0 } };

  await api.update('participations', participation.$id, { checked_in: true });

  const xp = xpForEventTypes(event.types);
  await grantXp(api, operatorId, xp);
  const { newBadges } = await syncBadges(api, operatorId);

  return { status: 200, body: { ok: true, alreadyCheckedIn: false, xp, newBadges } };
}

/** event.checkin_guest: confirma o convidado e dá o XP de anfitrião ao operador que o convidou (uma vez só). */
export async function eventCheckinGuest({ api, userId, payload }) {
  const { participationId } = payload ?? {};
  if (typeof participationId !== 'string') return fail(400, 'invalid_payload', 'Envie a participação do convidado.');
  if (!(await hasCapability(api, userId, 'events.checkin'))) return forbidden();

  const participation = await api.get('visitor_participations', participationId, { method: 'select', values: ['*', 'guest.*'] });
  if (participation.checked_in) return { status: 200, body: { ok: true, alreadyCheckedIn: true, xp: 0 } };

  await api.update('visitor_participations', participationId, { checked_in: true });

  const host = participation.guest?.operator?.$id ?? participation.guest?.operator;
  if (host) await grantXp(api, host, XP_GUEST_CHECKIN);

  return { status: 200, body: { ok: true, alreadyCheckedIn: false, xp: host ? XP_GUEST_CHECKIN : 0 } };
}
