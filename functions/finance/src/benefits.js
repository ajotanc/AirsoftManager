// Benefícios de mensalidade (menu Financeiro > Benefícios): isenção ou desconto por operador, em um mês ou recorrente.
// A mensalidade aplica o benefício na geração (functions/monthly-fee). Cobrança que já existe nunca é alterada.
import { BENEFIT_PERCENTS, REFERENCE_PATTERN, monthIndex, referenceOf } from '../../shared/benefits.js';
import { hasCapability } from '../../shared/permissions.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });
const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);
const notFound = (error) => {
  if (error.status === 404) return null;
  throw error;
};

/**
 * benefit.save: cria (sem benefitId) ou edita um benefício. Só o financeiro.
 * - percent só 50 (meia) ou 100 (isenção); recurring vale todo mês e não tem mês; senão `reference` ("MM/AAAA") é obrigatório.
 * - mês de um benefício que não é recorrente: do mês atual em diante e ainda sem cobrança do operador (cobrança criada não muda).
 * - benefício já aplicado em uma cobrança só muda o motivo (para o comprovante não mentir): para o resto, exclua e crie outro.
 */
export async function benefitSave({ api, userId, payload, now = new Date() }) {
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

  if (!recurring) {
    if (monthIndex(reference) < monthIndex(referenceOf(now))) return fail(400, 'past_month', 'Esse mês já passou. Escolha o mês atual ou um futuro.');
    const billed = (await api.listAll('payments', equal('reference', reference), equal('category', 'monthly_fee'))).some((payment) => idOf(payment.operator) === operatorId);
    if (billed) return fail(409, 'already_billed', 'Esse mês já foi cobrado. Escolha outro mês.');
  }

  const row = { operator: operatorId, percent, recurring, reference, reason };
  if (!benefitId) {
    const benefit = await api.create('benefits', row, [`read("user:${operatorId}")`]);
    return { status: 200, body: { ok: true, benefit } };
  }

  const existing = await api.get('benefits', benefitId, { method: 'select', values: ['*', 'operator.$id', 'payments.$id'] }).catch(notFound);
  if (!existing) return fail(404, 'not_found', 'Benefício não encontrado.');
  if ((existing.payments ?? []).length > 0) {
    const same = idOf(existing.operator) === operatorId && existing.percent === percent && existing.recurring === recurring && (existing.reference ?? null) === reference;
    if (!same) return fail(409, 'in_use', 'Este benefício já foi aplicado em uma cobrança. Só o motivo pode mudar; para o resto, exclua e crie outro.');
    const benefit = await api.update('benefits', benefitId, { reason });
    return { status: 200, body: { ok: true, benefit } };
  }
  // operador diferente: a leitura da linha passa para ele (a função não consegue trocar permissão, então recria a linha)
  if (idOf(existing.operator) !== operatorId) return fail(400, 'operator_locked', 'Para trocar o operador, exclua o benefício e crie outro.');
  const benefit = await api.update('benefits', benefitId, row);
  return { status: 200, body: { ok: true, benefit } };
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
