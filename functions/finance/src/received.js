// Aviso para quem cuida do financeiro: um operador enviou o comprovante de um pagamento.
import { idOf, notify, quietly, withCapability } from '../../shared/notify.js';

async function subject(api, payment) {
  if (payment.category === 'monthly_fee') return `da mensalidade ${payment.reference}`;
  if (payment.category === 'enrollment') return 'da matrícula';
  if (payment.category === 'goal' && payment.goal) {
    const goal = payment.goal.title ? payment.goal : await api.get('goals', idOf(payment.goal));
    return `da meta ${goal.title}`;
  }
  return `de "${payment.description || 'uma cobrança'}"`;
}

/** Avisa quem tem finance.manage (menos quem pagou). Sem `key`: um comprovante reenviado avisa de novo. */
export const paymentReceived = (api, payment, payerId, send) => quietly(`financeiro, pagamento ${payment.$id}`, async () => {
  const recipients = (await withCapability(api, 'finance.manage')).filter((id) => id !== payerId);
  if (recipients.length === 0) return;
  const payer = await api.get('operators', payerId);
  await notify(api, recipients, {
    title: 'Pagamento para conferir',
    body: `${payer.codename || payer.name || 'Um operador'} efetuou o pagamento ${await subject(api, payment)}.`,
    url: '/management/finance/payments',
  }, send);
});
