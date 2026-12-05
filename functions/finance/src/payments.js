// Cobranças: o app não escreve direto; quem confirma é o financeiro (settle.js).
import { hasCapability } from '../../shared/permissions.js';
import { paymentReceived } from './received.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const ok = (body = {}) => ({ status: 200, body: { ok: true, ...body } });

/**
 * payment.create: cria uma cobrança. O operador só cria para si mesmo e nunca como "paga"; financeiro/admin cria para qualquer um.
 * payment.receipt: envia o comprovante (o status volta para "pendente"); o dono ou o financeiro.
 */
// o operador só cria cobrança de si mesmo e só destas categorias (mensalidade avulsa e as demais são do financeiro)
const OWNER_PAYMENT_CATEGORIES = ['enrollment', 'goal', 'tournament_registration'];
const OWNER_PAYMENT_FIELDS = ['amount', 'status', 'category', 'reference', 'receipt_url', 'operator', 'goal', 'tournament', 'due_date', 'description'];
const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);
const validMoney = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 100000;
const notFound = (error) => {
  if (error.status === 404) return null;
  throw error;
};

/**
 * Valor que o operador pode pagar, decidido no servidor: matrícula = mensalidade da equipe; inscrição de torneio = preço do torneio;
 * meta = o valor que ele escolheu (positivo), para uma meta que existe.
 */
async function ownerPaymentAmount(api, data) {
  if (data.category === 'tournament_registration') {
    const tournament = await api.get('tournaments', idOf(data.tournament)).catch(notFound);
    if (!tournament) return { error: fail(404, 'tournament_not_found', 'Torneio não encontrado.') };
    if (!tournament.is_paid) return { error: fail(400, 'free_tournament', 'Este torneio é gratuito.') };
    return { amount: tournament.price };
  }
  if (data.category === 'goal') {
    if (!(await api.get('goals', idOf(data.goal)).catch(notFound))) return { error: fail(404, 'goal_not_found', 'Meta não encontrada.') };
    return { amount: data.amount };
  }
  const fee = Number.parseFloat(process.env.MONTHLY_FEE);
  return { amount: Number.isFinite(fee) && fee > 0 ? fee : data.amount };
}

export async function paymentCreate({ api, userId, payload }, send) {
  const data = payload?.data;
  if (!data || typeof data !== 'object') return fail(400, 'invalid_payload', 'Envie a cobrança.');
  const finance = await hasCapability(api, userId, 'finance.manage');
  const owner = data.operator === userId;
  if (!finance && !owner) return forbidden();

  let row = { ...data, status: data.status };
  if (!finance) {
    if (!OWNER_PAYMENT_CATEGORIES.includes(data.category)) return fail(400, 'invalid_category', 'Categoria de cobrança inválida.');
    const { amount, error } = await ownerPaymentAmount(api, data);
    if (error) return error;
    if (!validMoney(amount)) return fail(400, 'invalid_amount', 'Valor inválido.');
    row = Object.fromEntries(Object.entries({ ...data, amount }).filter(([key]) => OWNER_PAYMENT_FIELDS.includes(key)));
    // nunca já "paga": só o financeiro confirma
    row.status = data.status === 'pending' ? 'pending' : 'created';
  }

  // a cobrança é lida só pelo dono (e pelo financeiro/admin, pela permissão da tabela)
  const payment = await api.create('payments', row, [`read("user:${data.operator}")`], payload.paymentId);
  if (owner && payment.receipt_url) await paymentReceived(api, payment, userId, send);
  return ok({ payment });
}

export async function paymentReceipt({ api, userId, payload }, send) {
  const { paymentId, receiptUrl } = payload ?? {};
  if (typeof paymentId !== 'string' || typeof receiptUrl !== 'string') return fail(400, 'invalid_payload', 'Envie o pagamento e o comprovante.');
  const payment = await api.get('payments', paymentId, { method: 'select', values: ['*', 'operator.$id', 'goal.*'] });
  const owner = (payment.operator?.$id ?? payment.operator) === userId;
  if (!owner && !(await hasCapability(api, userId, 'finance.manage'))) return forbidden();
  if (payment.status === 'paid') return fail(409, 'already_paid', 'Este pagamento já foi confirmado.');

  const updated = await api.update('payments', paymentId, { receipt_url: receiptUrl, status: 'pending' });
  if (owner) await paymentReceived(api, payment, userId, send);
  return ok({ payment: updated });
}
