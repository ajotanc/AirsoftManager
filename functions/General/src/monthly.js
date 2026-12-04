// Mensalidades: rodam todo dia 1 (agendamento da própria função General) e criam a cobrança do mês para cada operador ativo.
// Chamar de novo no mesmo mês não duplica nada.
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });
const notEqual = (attribute, value) => ({ method: 'notEqual', attribute, values: [value] });

export async function monthlyFee(api, { amount, dueDay, now = new Date() }) {
  if (!Number.isFinite(amount) || !Number.isInteger(dueDay)) throw new Error('Defina MONTHLY_FEE e DUE_DATE nas variáveis da função.');

  const reference = `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  const dueDate = new Date(now.getFullYear(), now.getMonth(), dueDay, 23, 59, 59).toISOString();
  // todos os operadores ativos (a listagem pagina: o Appwrite devolve só 25 por vez)
  const operators = await api.listAll('operators', equal('status', true), notEqual('role', 'recruit'), notEqual('role', 'visitor'));
  const alreadyBilled = new Set((await api.listAll('payments', equal('reference', reference), equal('category', 'monthly_fee'))).map((payment) => payment.operator?.$id ?? payment.operator));

  let created = 0;
  for (const { $id } of operators) {
    if (alreadyBilled.has($id)) continue;
    await api.create('payments', { operator: $id, amount, status: 'created', category: 'monthly_fee', reference, due_date: dueDate, description: `Mensalidade · ${reference}` }, [`read("user:${$id}")`]);
    created++;
  }
  return { reference, operators: operators.length, created, skipped: operators.length - created };
}
