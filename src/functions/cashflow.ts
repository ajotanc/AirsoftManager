type Movement = { type: string; amount: number; reference: string };

/** Entradas e saídas somadas. As saídas podem estar gravadas com sinal negativo. */
export const cashTotals = (rows: Movement[]) =>
  rows.reduce(
    (totals, row) => {
      totals[row.type === "income" ? "income" : "expense"] += Math.abs(Number(row.amount));
      return totals;
    },
    { income: 0, expense: 0 },
  );

/** Entradas e saídas de um mês (`MM/YYYY`). */
export const monthTotals = (rows: Movement[], reference: string) => cashTotals(rows.filter((row) => row.reference === reference));

/** Saldo disponível: tudo o que entrou menos tudo o que saiu, de todos os anos. */
export const availableBalance = (rows: Movement[]) => {
  const { income, expense } = cashTotals(rows);
  return income - expense;
};

/** Quanto das entradas do mês ainda está em caixa, de 0 a 1. */
export const keptShare = ({ income, expense }: { income: number; expense: number }) =>
  income > 0 ? Math.max(0, income - expense) / income : 0;
