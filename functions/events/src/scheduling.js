// Cronograma e caronas: escritas de quem não é dono da linha (o líder, o motorista), feitas no servidor.
import { hasCapability } from '../../shared/permissions.js';
import { notify, quietly } from '../../shared/notify.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });

const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);
// o dia do cronograma vale no horário da Bahia (UTC-3), como no resto do app
const bahiaDay = (date) => new Date(new Date(date).getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

/**
 * schedule.finalize: o líder do cronograma (ou quem tem schedules.manage) registra o relatório e os presentes.
 * Só a partir do dia marcado, uma vez só, e os presentes precisam ser operadores do cronograma.
 */
export async function scheduleFinalize({ api, userId, payload }) {
  const { scheduleId, data } = payload ?? {};
  if (typeof scheduleId !== 'string' || !data || typeof data !== 'object') return fail(400, 'invalid_payload', 'Envie o cronograma e o relatório.');

  const schedule = await api.get('schedules', scheduleId, { method: 'select', values: ['*', 'leader.$id', 'operators.$id'] }).catch((error) => {
    if (error.status === 404) return null;
    throw error;
  });
  if (!schedule) return fail(404, 'not_found', 'Cronograma não encontrado.');
  if (idOf(schedule.leader) !== userId && !(await hasCapability(api, userId, 'schedules.manage'))) return fail(403, 'forbidden', 'Só o líder finaliza este cronograma.');
  if (schedule.status !== 'scheduled') return fail(409, 'not_open', 'Este cronograma já foi finalizado ou cancelado.');
  if (bahiaDay(schedule.date) > bahiaDay(Date.now())) return fail(409, 'too_early', 'O cronograma só pode ser finalizado a partir do dia marcado.');

  const members = new Set((schedule.operators ?? []).map(idOf));
  const attended = (Array.isArray(data.attended) ? data.attended : []).filter((id) => members.has(id));
  const updated = await api.update('schedules', scheduleId, { report: String(data.report ?? '').slice(0, 5000), attended, status: 'completed' });
  return { status: 200, body: { ok: true, schedule: updated } };
}

/** carpool.respond: o motorista da carona (ou quem tem events.manage) aceita ou recusa um pedido pendente. */
export async function carpoolRespond({ api, userId, payload }) {
  const { requestId, status } = payload ?? {};
  if (typeof requestId !== 'string' || !['accepted', 'rejected'].includes(status)) return fail(400, 'invalid_payload', 'Envie o pedido e a resposta.');

  const request = await api.get('carpool_requests', requestId, { method: 'select', values: ['*', 'requester.$id', 'carpool.*', 'carpool.vehicle.*', 'carpool.event.$id'] }).catch((error) => {
    if (error.status === 404) return null;
    throw error;
  });
  if (!request) return fail(404, 'not_found', 'Pedido não encontrado.');
  const driver = idOf(request.carpool?.vehicle?.driver);
  if (driver !== userId && !(await hasCapability(api, userId, 'events.manage'))) return fail(403, 'forbidden', 'Só o motorista responde a este pedido.');
  if (request.status !== 'pending') return fail(409, 'already_answered', 'Este pedido já foi respondido.');
  if (status === 'accepted' && !((request.carpool?.available_seats ?? 0) > 0)) return fail(409, 'no_seats', 'Esta carona não tem mais vagas.');

  const updated = await api.update('carpool_requests', requestId, { status });
  await quietly(`resposta de carona ${requestId}`, () => notify(api, [idOf(request.requester)], {
    title: status === 'accepted' ? 'Carona confirmada 🚗' : 'Carona recusada',
    body: status === 'accepted' ? 'Sua vaga na carona foi aceita.' : 'Seu pedido de carona foi recusado. Procure outra no evento.',
    url: request.carpool?.event?.$id ? `/events/${request.carpool.event.$id}` : '/dashboard',
    key: `ride:${requestId}:${status}`,
  }));
  return { status: 200, body: { ok: true, request: updated } };
}
