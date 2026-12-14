// Benefícios de mensalidade (menu Financeiro > Benefícios): isenção ou desconto por operador, em um mês ou recorrente.
// A mensalidade aplica o benefício na geração (functions/monthly-fee). Para benefícios de um mês específico,
// se já existir mensalidade em aberto naquela referência, ela é excluída e regerada com o benefício aplicado.
import { BENEFIT_PERCENTS, REFERENCE_PATTERN, feeDescription, feeWith, monthIndex, pickBenefit, referenceOf } from '../../shared/benefits.js';
import { hasCapability } from '../../shared/permissions.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });
const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);
const OPEN_PAYMENT_STATUSES = ['created', 'overdue'];
const notFound = (error) => {
  if (error.status === 404) return null;
  throw error;
};

/**
 * benefit.save: cria (sem benefitId) ou edita um benefício. Só o financeiro.
 * - percent só 50 (meia) ou 100 (isenção); recurring vale todo mês e não tem mês; senão `reference` ("MM/AAAA") é obrigatório.
 * - benefício de um mês específico aceita do mês atual em diante: se já existir mensalidade em aberto na referência
 *   escolhida, exclui a antiga e gera a nova com o benefício aplicado; se já foi paga ou está em análise, recusa.
 * - benefício já aplicado em uma cobrança só muda o motivo (para o comprovante não mentir): para o resto, exclua e crie outro.
 */
export async function benefitSave({ api, userId, payload, now = new Date(), monthlyFee = Number.parseFloat(process.env.MONTHLY_FEE) }) {
  if (!(await hasCapability(api, userId, 'finance.manage'))) return forbidden();

  const { benefitId, data } = payload ?? {};
  if (!data || typeof data !== 'object') return fail(400, 'invalid_payload', 'Envie o benefício.');
  const operatorId = idOf(data.operator);
  const { percent, recurring } = data;
  const reason = String(data.reason ?? '').trim().slice(0, 255);
  if (typeof operatorId !== 'string' || !operatorId) return fail(400, 'invalid_operator', 'Escolha o operador.');
  if (!BENEFIT_PERCENTS.includes(percent)) return fail(400, 'invalid_percent', 'Escolha o tipo do benefício: meia ou isento.');
  if (typeof recurring !== 'boolean') return fail(400, 'invalid_payload', 'Informe se o benefício é recorrente.');
  const reference = recurring ? null : data.reference;
  if (!recurring && !REFERENCE_PATTERN.test(String(reference))) return fail(400, 'invalid_reference', 'Escolha o mês do benefício.');

  if (!(await api.get('operators', operatorId).catch(notFound))) return fail(404, 'operator_not_found', 'Operador não encontrado.');

  // Se for edição, valida existência e regra de benefício já aplicado antes de mexer em cobranças
  let existingBenefit = null;
  if (benefitId) {
    existingBenefit = await api.get('benefits', benefitId, { method: 'select', values: ['*', 'operator.$id', 'payments.$id'] }).catch(notFound);
    if (!existingBenefit) return fail(404, 'not_found', 'Benefício não encontrado.');
    if ((existingBenefit.payments ?? []).length > 0) {
      const same =
        idOf(existingBenefit.operator) === operatorId &&
        existingBenefit.percent === percent &&
        existingBenefit.recurring === recurring &&
        (existingBenefit.reference ?? null) === reference;
      if (!same) return fail(409, 'in_use', 'Este benefício já foi aplicado em uma cobrança. Só o motivo pode mudar; para o resto, exclua e crie outro.');
      const benefit = await api.update('benefits', benefitId, { reason });
      return { status: 200, body: { ok: true, benefit, regeneratedPayment: false } };
    }
    // operador diferente: a leitura da linha passa para ele (a função não consegue trocar permissão, então recria a linha)
    if (idOf(existingBenefit.operator) !== operatorId) return fail(400, 'operator_locked', 'Para trocar o operador, exclua o benefício e crie outro.');
  }

  // Se for benefício de um mês específico, aceita do mês atual em diante e confere se já existe mensalidade naquela referência
  let existingPayment = null;
  if (!recurring) {
    if (monthIndex(reference) < monthIndex(referenceOf(now))) {
      return fail(400, 'past_month', 'Esse mês já passou. Escolha o mês atual ou um futuro.');
    }

    const payments = await api.listAll('payments', equal('reference', reference), equal('category', 'monthly_fee'));
    existingPayment = payments.find((payment) => idOf(payment.operator) === operatorId) ?? null;

    if (existingPayment && !OPEN_PAYMENT_STATUSES.includes(existingPayment.status)) {
      return fail(409, 'already_paid', 'A mensalidade desse mês já foi paga ou está em análise e não pode ser substituída.');
    }

    if (existingPayment && (!Number.isFinite(monthlyFee) || monthlyFee <= 0)) {
      return fail(500, 'missing_monthly_fee', 'Valor padrão da mensalidade não configurado no servidor.');
    }
  }

  const row = { operator: operatorId, percent, recurring, reference, reason };
  const benefit = benefitId
    ? await api.update('benefits', benefitId, row)
    : await api.create('benefits', row, [`read("user:${operatorId}")`]);

  // Existindo mensalidade em aberto na referência escolhida, exclui a antiga e gera a nova com o benefício ativo
  let regeneratedPayment = false;
  if (!recurring && existingPayment) {
    const allBenefits = await api.listAll('benefits');
    const activeBenefit = pickBenefit(allBenefits, operatorId, reference);
    const fee = feeWith(monthlyFee, activeBenefit);

    await api.remove('payments', existingPayment.$id);
    await api.create(
      'payments',
      {
        operator: operatorId,
        amount: fee,
        status: fee === 0 ? 'paid' : (existingPayment.status === 'overdue' ? 'overdue' : 'created'),
        category: 'monthly_fee',
        reference,
        due_date: existingPayment.due_date,
        description: feeDescription(reference, activeBenefit),
        ...(activeBenefit && { benefit: activeBenefit.$id }),
      },
      [`read("user:${operatorId}")`],
    );
    regeneratedPayment = true;
  }

  return { status: 200, body: { ok: true, benefit, regeneratedPayment } };
}

/** benefit.delete: apaga o benefício. As cobranças em que foi aplicado ficam (perdem só o vínculo) com o texto do comprovante. */
export async function benefitDelete({ api, userId, payload }) {
  if (!(await hasCapability(api, userId, 'finance.manage'))) return forbidden();
  const { benefitId } = payload ?? {};
  if (typeof benefitId !== 'string' || !benefitId) return fail(400, 'invalid_payload', 'Envie o benefício.');
  if (!(await api.get('benefits', benefitId).catch(notFound))) return fail(404, 'not_found', 'Benefício não encontrado.');
  await api.remove('benefits', benefitId);
  return { status: 200, body: { ok: true } };
}
