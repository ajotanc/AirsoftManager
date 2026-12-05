// Avisos para o time: evento novo, escalação em cronograma e inscrições de torneio abertas.
import { hasCapability } from '../../shared/permissions.js';
import { activeOperators, idOf, members, notify } from '../../shared/notify.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const dayMonth = (date) => (date ? new Date(date).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }) : '');

/** schedule.announce: avisa escalados e líder (menos quem salvou). Quem já foi avisado daquela data não é avisado de novo. */
export async function scheduleAnnounce({ api, userId, payload }, send) {
  if (typeof payload?.scheduleId !== 'string') return fail(400, 'invalid_payload', 'Envie o cronograma.');
  const schedule = await api.get('schedules', payload.scheduleId, { method: 'select', values: ['*', 'leader.$id', 'operators.$id'] });
  if (idOf(schedule.leader) !== userId && !(await hasCapability(api, userId, 'schedules.manage'))) return forbidden();
  if (schedule.status !== 'scheduled') return fail(409, 'not_open', 'Este cronograma não está mais agendado.');
  const recipients = [...(schedule.operators ?? []), schedule.leader].map(idOf).filter((id) => id && id !== userId);
  const result = await notify(api, recipients, {
    title: 'Você está no cronograma 🗓️',
    body: [schedule.description, dayMonth(schedule.date)].filter(Boolean).join(' · ') || 'Confira o cronograma.',
    url: '/administrative/schedules',
    key: `schedule:${schedule.$id}:${dayMonth(schedule.date)}`,
  }, send);
  return { status: 200, body: { ok: true, ...result } };
}

/** tournament.announce: inscrições abertas (uma vez por torneio). */
export async function tournamentAnnounce({ api, userId, payload }, send) {
  if (!(await hasCapability(api, userId, 'tournaments.manage'))) return forbidden();
  if (typeof payload?.tournamentId !== 'string') return fail(400, 'invalid_payload', 'Envie o torneio.');
  const tournament = await api.get('tournaments', payload.tournamentId);
  if (tournament.status !== 'open') return fail(409, 'not_open', 'As inscrições deste torneio não estão abertas.');
  const result = await notify(api, await members(api), {
    title: 'Inscrições abertas 🏆',
    body: [tournament.name, dayMonth(tournament.date)].filter(Boolean).join(' · '),
    url: `/tournament/${tournament.$id}`,
    key: `tournament:${tournament.$id}`,
  }, send);
  return { status: 200, body: { ok: true, ...result } };
}

/** event.announce: avisa o time de um evento novo (uma vez por evento). Visitante só recebe se o evento aceitar visitantes. */
export async function eventAnnounce({ api, userId, payload }, send) {
  if (!(await hasCapability(api, userId, 'events.manage'))) return forbidden();
  if (typeof payload?.eventId !== 'string') return fail(400, 'invalid_payload', 'Envie o evento.');
  const event = await api.get('events', payload.eventId);
  if (event.is_finished) return fail(409, 'finished', 'Este evento já foi finalizado.');
  const limited = new Set((await api.listAll('roles')).filter((role) => role.limited).map((role) => role.$id));
  const recipients = (await activeOperators(api)).filter((operator) => event.allow_visitors || !(operator.role === 'visitor' || limited.has(operator.role))).map((operator) => operator.$id);
  const date = event.date ? new Date(event.date).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }) : '';
  const result = await notify(api, recipients, {
    title: 'Nova missão no calendário',
    body: [event.title, date, event.location].filter(Boolean).join(' · '),
    url: `/events/${event.$id}`,
    key: `event:${event.$id}`,
  }, send);
  return { status: 200, body: { ok: true, ...result } };
}
