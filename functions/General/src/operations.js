// Operações privilegiadas que dão XP/insígnias: feitas aqui (e não no app) para só quem tem o papel certo conseguir disparar
// e para cada fato valer XP uma única vez.
import { XP_GUEST_CHECKIN, XP_PAYMENT, XP_PAYMENT_GOAL, xpForEventTypes } from './badges-rules.js';
import { getProgress, grantXp, syncBadges } from './progress.js';
import { hasCapability, syncLabels, whoIs } from './permissions.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });



const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');

/** progress.sync: recalcula as insígnias do próprio operador (ou de outro, se o chamador for gestor). */
export async function syncProgress({ api, userId, payload }) {
  const target = payload?.operatorId || userId;
  if (target !== userId) {
    // sincronizar o progresso de outro operador é coisa de quem gere gente, confirma presença ou cuida do financeiro
    const { capabilities } = await whoIs(api, userId);
    if (!['operators.manage', 'events.checkin', 'finance.manage'].some((capability) => capabilities.has(capability))) return forbidden();
  }

  const { progress, newBadges } = await syncBadges(api, target);
  return { status: 200, body: { ok: true, progress, newBadges } };
}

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

/**
 * payment.settle: confirma o pagamento (financeiro/admin), lança no caixa, soma à meta, dá o XP ao pagador e aplica o efeito
 * da categoria (matrícula ativa o operador; inscrição confirma o torneio). Chamar de novo não duplica nada.
 */
export async function paymentSettle({ api, userId, payload }) {
  const { paymentId } = payload ?? {};
  if (typeof paymentId !== 'string') return fail(400, 'invalid_payload', 'Envie o pagamento.');
  if (!(await hasCapability(api, userId, 'finance.manage'))) return forbidden();

  const payment = await api.get('payments', paymentId, { method: 'select', values: ['*', 'operator.$id', 'goal.*'] });
  const payerId = payment.operator?.$id ?? payment.operator;
  if (!payerId) return fail(409, 'no_operator', 'Este pagamento não tem operador.');

  if (payment.status !== 'paid') await api.update('payments', paymentId, { status: 'paid' });

  // a meta é RECALCULADA (soma dos pagamentos pagos dela), não incrementada: repetir ou retomar uma confirmação interrompida não soma duas vezes
  if (payment.goal) {
    const paid = await api.listAll('payments', equal('goal', payment.goal.$id), equal('status', 'paid'));
    await api.update('goals', payment.goal.$id, { current_amount: paid.reduce((sum, item) => sum + (item.amount || 0), 0) });
  }

  const existing = await api.listAll('cashflow', equal('payment', paymentId));
  if (existing.length > 0) return { status: 200, body: { ok: true, alreadySettled: true, xp: 0, status: 'paid' } };

  await api.create('cashflow', {
    description: payment.description,
    amount: payment.amount,
    type: 'income',
    category: payment.category,
    reference: payment.reference,
    date: new Date().toISOString(),
    receipt_url: payment.receipt_url,
    payment: paymentId,
  });

  const xp = payment.category === 'goal' ? XP_PAYMENT_GOAL : XP_PAYMENT;
  await grantXp(api, payerId, xp);

  if (payment.category === 'enrollment') {
    await api.update('operators', payerId, { status: true, role: 'operator' });
    await syncLabels(api, payerId, 'operator');
  }

  if (payment.category === 'tournament_registration' && payment.tournament) {
    const tournamentId = payment.tournament.$id ?? payment.tournament;
    const registrations = await api.listAll('tournament_registrations', equal('tournament', tournamentId), equal('operator', payerId));
    if (registrations[0]) await api.update('tournament_registrations', registrations[0].$id, { status: 'confirmed' });
    else await api.create('tournament_registrations', { tournament: tournamentId, operator: payerId, status: 'confirmed' });
  }

  const { newBadges } = await syncBadges(api, payerId);
  return { status: 200, body: { ok: true, alreadySettled: false, xp, status: 'paid', newBadges } };
}

export { getProgress };
