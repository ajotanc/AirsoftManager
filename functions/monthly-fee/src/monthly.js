// Mensalidades: rodam todo dia 1 (cron da própria função) e criam a cobrança do mês para cada operador ativo.
// Chamar de novo no mesmo mês não duplica nada.
import { notify, quietly } from '../../shared/notify.js';
import { feeDescription, feeWith, pickBenefit, referenceOf } from '../../shared/benefits.js';
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });
const notEqual = (attribute, value) => ({ method: 'notEqual', attribute, values: [value] });

export async function monthlyFee(api, { amount, dueDay, now = new Date() }) {
  if (!Number.isFinite(amount) || !Number.isInteger(dueDay)) throw new Error('Defina MONTHLY_FEE e DUE_DATE nas variáveis da função.');

  const reference = referenceOf(now);
  const dueDate = new Date(now.getFullYear(), now.getMonth(), dueDay, 23, 59, 59).toISOString();
  // todos os operadores ativos (a listagem pagina: o Appwrite devolve só 25 por vez)
  // cargos com acesso de visitante (roles.limited) não pagam mensalidade
  const limited = new Set((await api.listAll('roles')).filter((role) => role.limited).map((role) => role.$id));
  const operators = (await api.listAll('operators', equal('status', true), notEqual('role', 'recruit'), notEqual('role', 'visitor'))).filter((operator) => !limited.has(operator.role));
  const alreadyBilled = new Set((await api.listAll('payments', equal('reference', reference), equal('category', 'monthly_fee'))).map((payment) => payment.operator?.$id ?? payment.operator));

  // benefícios (isenção/desconto): vale o de maior percentual; isenção vira cobrança de valor 0 já quitada (fica de comprovante)
  const benefits = await api.listAll('benefits');

  let created = 0;
  const billed = [];
  for (const { $id } of operators) {
    if (alreadyBilled.has($id)) continue;
    const benefit = pickBenefit(benefits, $id, reference);
    const fee = feeWith(amount, benefit);
    await api.create('payments', {
      operator: $id, amount: fee, status: fee === 0 ? 'paid' : 'created', category: 'monthly_fee', reference, due_date: dueDate,
      description: feeDescription(reference, benefit), ...(benefit && { benefit: benefit.$id }),
    }, [`read("user:${$id}")`]);
    created++;
    if (fee > 0) billed.push($id);
  }
  if (billed.length) {
    await quietly(`mensalidade ${reference}`, () => notify(api, billed, { title: 'Nova mensalidade 💳', body: `Mensalidade ${reference} disponível. Vence dia ${dueDay}.`, url: '/administrative/finance/payments', key: `fee:${reference}` }));
  }
  return { reference, operators: operators.length, created, skipped: operators.length - created };
}
