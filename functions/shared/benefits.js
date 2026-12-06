// Benefícios de mensalidade (isenção ou desconto): qual vale no mês, quanto fica e como a cobrança se descreve.
// Um benefício é recorrente (vale todo mês, até ser excluído) ou de um mês só (`reference` = "MM/AAAA"). Vale o MAIOR percentual; não soma.

// Tipos de benefício permitidos (percentual da mensalidade perdoado): meia = 50, isenção = 100. A tela espelha esta lista (src/constants/benefits.ts).
export const BENEFIT_PERCENTS = [50, 100];

export const REFERENCE_PATTERN = /^(0[1-9]|1[0-2])\/\d{4}$/;
const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);
const round2 = (value) => Math.round(value * 100) / 100;

/** "MM/AAAA" do mês de uma data. */
export const referenceOf = (date) => `${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;

/** AAAAMM de um "MM/AAAA", para comparar meses. */
export const monthIndex = (reference) => Number(reference.slice(3)) * 100 + Number(reference.slice(0, 2));

/** Benefício que vale para o operador no mês: o de maior percentual; no empate, o de um mês só (fica registrado como Bônus). */
export function pickBenefit(benefits, operatorId, reference) {
  return benefits
    .filter((benefit) => idOf(benefit.operator) === operatorId && (benefit.recurring || benefit.reference === reference))
    .sort((a, b) => b.percent - a.percent || Number(a.recurring) - Number(b.recurring))[0];
}

/** Valor da mensalidade com o benefício aplicado (sem benefício, o valor cheio). */
export const feeWith = (amount, benefit) => (benefit ? round2(amount * (1 - benefit.percent / 100)) : amount);

/** Texto da cobrança: "Mensalidade · 12/2026 · Isento" | "· Bônus 50%" (um mês) | "· Fixo 50%" (recorrente). */
export function feeDescription(reference, benefit) {
  const base = `Mensalidade · ${reference}`;
  if (!benefit) return base;
  if (benefit.percent >= 100) return `${base} · Isento`;
  return `${base} · ${benefit.recurring ? 'Fixo' : 'Bônus'} ${benefit.percent}%`;
}
