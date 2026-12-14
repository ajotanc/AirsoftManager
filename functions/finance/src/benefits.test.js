import { describe, expect, it } from 'vitest';
import { benefitDelete, benefitSave } from './benefits.js';
import { ROLE_ROWS } from '../../shared/test-support.js';

// api falso em memória: linhas por tabela
const fakeApi = (rows = {}) => {
  const data = { roles: ROLE_ROWS, ...rows };
  return {
    rows: data,
    get: async (table, id) => {
      const row = data[table]?.[id];
      if (!row) throw Object.assign(new Error('not found'), { status: 404 });
      return row;
    },
    listAll: async (table, ...queries) => Object.values(data[table] ?? {}).filter((row) => queries.every((q) => q.values.includes(row[q.attribute]))),
    create: async (table, row, _permissions, id = `new${Object.keys(data[table] ?? {}).length}`) => {
      data[table] = { ...data[table], [id]: { $id: id, ...row } };
      return data[table][id];
    },
    update: async (table, id, row) => {
      data[table][id] = { ...data[table][id], ...row };
      return data[table][id];
    },
    remove: async (table, id) => { delete data[table][id]; },
    setLabels: async () => {},
  };
};
const operators = { u1: { $id: 'u1', role: 'operator', status: true }, f: { $id: 'f', role: 'financial', status: true } };
const now = new Date(2026, 11, 6); // 06/12/2026
const call = (api, payload, userId = 'f', monthlyFee = 60) => benefitSave({ api, userId, payload, now, monthlyFee });
const recurring = { operator: 'u1', percent: 50, recurring: true, reason: 'Fundador' };

describe('benefitSave', () => {
  it('só o financeiro cria benefício', async () => {
    const api = fakeApi({ operators });
    expect((await call(api, { data: recurring }, 'u1')).status).toBe(403);
    expect(api.rows.benefits).toBeUndefined();
  });

  it('recorrente: grava sem mês (mesmo que o app mande um)', async () => {
    const api = fakeApi({ operators });
    const { body } = await call(api, { data: { ...recurring, reference: '01/2027' } });
    expect(body.benefit).toMatchObject({ operator: 'u1', percent: 50, recurring: true, reference: null, reason: 'Fundador' });
    expect(body.regeneratedPayment).toBe(false);
  });

  it('um mês só: exige "MM/AAAA" e um tipo válido (50 ou 100)', async () => {
    const api = fakeApi({ operators });
    expect((await call(api, { data: { ...recurring, recurring: false } })).body.code).toBe('invalid_reference');
    expect((await call(api, { data: { ...recurring, recurring: false, reference: '2027-01' } })).body.code).toBe('invalid_reference');
    expect((await call(api, { data: { ...recurring, percent: 0 } })).body.code).toBe('invalid_percent');
    expect((await call(api, { data: { ...recurring, percent: 30 } })).body.code).toBe('invalid_percent'); // só meia (50) ou isenção (100)
    expect((await call(api, { data: { ...recurring, recurring: false, reference: '01/2027', percent: 100 } })).status).toBe(200);
  });

  it('recusa mês anterior ao atual (past_month)', async () => {
    const api = fakeApi({ operators });
    expect((await call(api, { data: { operator: 'u1', percent: 50, recurring: false, reference: '11/2026', reason: 'Atrasado' } })).body.code).toBe('past_month');
  });

  it('permite o mês atual mesmo já cobrado: exclui mensalidade em aberto e gera nova com desconto (50%)', async () => {
    const dueDate = '2026-12-20T23:59:59.000Z';
    const api = fakeApi({
      operators,
      payments: {
        p1: { $id: 'p1', operator: { $id: 'u1' }, reference: '12/2026', category: 'monthly_fee', amount: 60, status: 'overdue', due_date: dueDate },
      },
    });

    const { status, body } = await call(api, { data: { operator: 'u1', percent: 50, recurring: false, reference: '12/2026', reason: 'Bônus' } });
    expect(status).toBe(200);
    expect(body.regeneratedPayment).toBe(true);
    expect(api.rows.payments.p1).toBeUndefined();

    const payments = Object.values(api.rows.payments);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      operator: 'u1',
      amount: 30,
      status: 'overdue',
      category: 'monthly_fee',
      reference: '12/2026',
      due_date: dueDate,
      description: 'Mensalidade · 12/2026 · Bônus 50%',
      benefit: body.benefit.$id,
    });
  });

  it('ao aplicar isenção (100%) em mensalidade em aberto, exclui a antiga e cria nova quitada com valor 0', async () => {
    const dueDate = '2026-12-20T23:59:59.000Z';
    const api = fakeApi({
      operators,
      benefits: {
        b0: { $id: 'b0', operator: 'u1', percent: 50, recurring: true, reference: null, reason: 'Fixo' },
      },
      payments: {
        p1: { $id: 'p1', operator: 'u1', reference: '12/2026', category: 'monthly_fee', amount: 30, status: 'created', due_date: dueDate },
      },
    });

    const { status, body } = await call(api, { data: { operator: 'u1', percent: 100, recurring: false, reference: '12/2026', reason: 'Destaque do mês' } });
    expect(status).toBe(200);
    expect(body.regeneratedPayment).toBe(true);
    expect(api.rows.payments.p1).toBeUndefined();

    const payments = Object.values(api.rows.payments);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      operator: 'u1',
      amount: 0,
      status: 'paid',
      category: 'monthly_fee',
      reference: '12/2026',
      due_date: dueDate,
      description: 'Mensalidade · 12/2026 · Isento',
      benefit: body.benefit.$id,
    });
  });

  it('recusa substituir mensalidade já paga ou em análise (comprovante enviado)', async () => {
    const apiPaid = fakeApi({
      operators,
      payments: { p1: { $id: 'p1', operator: { $id: 'u1' }, reference: '12/2026', category: 'monthly_fee', amount: 60, status: 'paid' } },
    });
    expect((await call(apiPaid, { data: { ...recurring, recurring: false, reference: '12/2026' } })).body.code).toBe('already_paid');

    const apiPending = fakeApi({
      operators,
      payments: { p1: { $id: 'p1', operator: { $id: 'u1' }, reference: '12/2026', category: 'monthly_fee', amount: 60, status: 'pending' } },
    });
    expect((await call(apiPending, { data: { ...recurring, recurring: false, reference: '12/2026' } })).body.code).toBe('already_paid');
  });

  it('operador inexistente é recusado', async () => {
    expect((await call(fakeApi({ operators }), { data: { ...recurring, operator: 'zz' } })).status).toBe(404);
  });

  it('benefício já aplicado em cobrança só muda o motivo (mesmo se a cobrança estiver paga)', async () => {
    const api = fakeApi({
      operators,
      payments: { p1: { $id: 'p1', operator: 'u1', reference: '12/2026', category: 'monthly_fee', amount: 0, status: 'paid' } },
      benefits: { b1: { $id: 'b1', operator: { $id: 'u1' }, percent: 100, recurring: false, reference: '12/2026', reason: 'a', payments: [{ $id: 'p1' }] } },
    });
    expect((await call(api, { benefitId: 'b1', data: { operator: 'u1', percent: 50, recurring: false, reference: '12/2026', reason: 'a' } })).body.code).toBe('in_use');
    const { body } = await call(api, { benefitId: 'b1', data: { operator: 'u1', percent: 100, recurring: false, reference: '12/2026', reason: 'Destaque' } });
    expect(body.benefit).toMatchObject({ percent: 100, reason: 'Destaque' });
    expect(body.regeneratedPayment).toBe(false);
  });

  it('benefício ainda não aplicado pode ser editado por inteiro', async () => {
    const api = fakeApi({ operators, benefits: { b1: { $id: 'b1', operator: { $id: 'u1' }, percent: 50, recurring: true, reference: null, reason: 'a', payments: [] } } });
    const { body } = await call(api, { benefitId: 'b1', data: { ...recurring, percent: 100, recurring: false, reference: '02/2027' } });
    expect(body.benefit).toMatchObject({ percent: 100, recurring: false, reference: '02/2027' });
  });
});

describe('benefitDelete', () => {
  it('só o financeiro apaga; benefício inexistente dá 404', async () => {
    const api = fakeApi({ operators, benefits: { b1: { $id: 'b1' } } });
    expect((await benefitDelete({ api, userId: 'u1', payload: { benefitId: 'b1' } })).status).toBe(403);
    expect((await benefitDelete({ api, userId: 'f', payload: { benefitId: 'nope' } })).status).toBe(404);
    expect((await benefitDelete({ api, userId: 'f', payload: { benefitId: 'b1' } })).status).toBe(200);
    expect(api.rows.benefits.b1).toBeUndefined();
  });
});
