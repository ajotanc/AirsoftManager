import { describe, expect, it } from 'vitest';
import { monthlyFee } from './monthly.js';

// api falso: guarda as linhas criadas e devolve as listas pedidas
const fakeApi = ({ operators, payments = [], roles = [] }) => {
  const created = [];
  return {
    created,
    listAll: async (table) => ({ operators: operators.map((operator) => ({ status: true, ...operator })), payments, roles, push_subscriptions: [] })[table],
    create: async (table, data) => { created.push({ table, data }); return data; },
  };
};

describe('monthlyFee', () => {
  const now = new Date(2026, 10, 1, 13); // 1/11/2026

  it('cobra todos os operadores, mesmo passando de 25 (o Appwrite devolve 25 por página)', async () => {
    const operators = Array.from({ length: 39 }, (_, i) => ({ $id: `op${i}` }));
    const api = fakeApi({ operators });
    const result = await monthlyFee(api, { amount: 30, dueDay: 10, now });

    expect(result).toEqual({ reference: '11/2026', operators: 39, created: 39, skipped: 0 });
    expect(api.created[0].data).toMatchObject({ status: 'created', category: 'monthly_fee', reference: '11/2026', amount: 30, description: 'Mensalidade · 11/2026' });
  });

  it('não cobra cargo com acesso de visitante', async () => {
    const api = fakeApi({ operators: [{ $id: 'a', role: 'operator' }, { $id: 'i', role: 'instructor' }], roles: [{ $id: 'instructor', limited: true }] });
    expect((await monthlyFee(api, { amount: 30, dueDay: 10, now })).created).toBe(1);
  });

  it('não duplica quem já tem a cobrança do mês', async () => {
    const api = fakeApi({ operators: [{ $id: 'a' }, { $id: 'b' }], payments: [{ operator: { $id: 'a' } }] });
    const result = await monthlyFee(api, { amount: 30, dueDay: 10, now });

    expect(result.created).toBe(1);
    expect(api.created.filter((row) => row.table === 'payments').map((row) => row.data.operator)).toEqual(['b']);
    // e só quem foi cobrado agora é avisado
    expect(api.created.filter((row) => row.table === 'notifications').map((row) => row.data.operator)).toEqual(['b']);
  });

  it('recusa valor ou dia de vencimento inválidos', async () => {
    await expect(monthlyFee(fakeApi({ operators: [] }), { amount: Number.NaN, dueDay: 10, now })).rejects.toThrow();
    await expect(monthlyFee(fakeApi({ operators: [] }), { amount: 30, dueDay: Number.NaN, now })).rejects.toThrow();
  });
});
