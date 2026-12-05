// Confirmação de pagamento: dá XP e aplica efeitos, então cada pagamento vale uma única vez.
import { XP_PAYMENT, XP_PAYMENT_GOAL } from '../../shared/badges-rules.js';
import { grantXp, syncBadges } from '../../shared/progress.js';
import { hasCapability, syncLabels } from '../../shared/permissions.js';
import { members, notify, quietly } from '../../shared/notify.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });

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
    const total = paid.reduce((sum, item) => sum + (item.amount || 0), 0);
    await api.update('goals', payment.goal.$id, { current_amount: total });
    const { target_amount: target, current_amount: before = 0, title, $id: goalId } = payment.goal;
    if (target > 0 && before < target && total >= target) {
      await quietly(`meta ${goalId}`, async () => notify(api, await members(api), { title: 'Meta alcançada 🎯', body: `A meta ${title} foi atingida. Obrigado, time!`, url: '/dashboard', key: `goal:${goalId}` }));
    }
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
  // o pagamento já está confirmado: falha no aviso não pode virar erro na tela do financeiro
  await notify(api, [payerId], { title: 'Pagamento confirmado ✅', body: `${payment.description || 'Seu pagamento'} foi confirmado.`, url: '/administrative/finance/payments', key: `payment:${paymentId}` })
    .catch((error) => console.error(`aviso do pagamento ${paymentId}: ${error.message}`));
  return { status: 200, body: { ok: true, alreadySettled: false, xp, status: 'paid', newBadges } };
}
