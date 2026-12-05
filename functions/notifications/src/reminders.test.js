import { describe, expect, it } from 'vitest';
import { eventReminders, feeReminders, schoolReminders } from './reminders.js';
import { byId, memoryApi } from '../../shared/test-support.js';

const person = ($id, role = 'operator') => ({ $id, role, status: true, codename: $id });
const noPush = async () => false;
const at = (day) => new Date(`${day}T11:00:00Z`);
const titles = (api) => api.sent().map((n) => `${n.operator}: ${n.title}`).sort();

describe('lembretes de mensalidade', () => {
  const payment = ($id, operator, due, status = 'created') => ({ $id, operator, category: 'monthly_fee', status, reference: '12/2026', due_date: `${due}T23:59:59Z` });

  it('avisa 3 dias antes, no dia e no atraso semanal; comprovante enviado ou pago não é cobrado', async () => {
    const api = memoryApi({
      operators: byId(person('a'), person('b'), person('c'), person('d'), person('e'), person('f')),
      payments: byId(payment('1', 'a', '2026-12-13'), payment('2', 'b', '2026-12-10'), payment('3', 'c', '2026-12-09'), payment('4', 'd', '2026-12-02'), payment('5', 'e', '2026-12-08'), payment('6', 'f', '2026-12-10', 'pending')),
    });
    await feeReminders(api, { now: at('2026-12-10'), send: noPush });
    expect(titles(api)).toEqual(['a: Mensalidade vencendo', 'b: Mensalidade vence hoje', 'c: Mensalidade atrasada', 'd: Mensalidade atrasada']);
    await feeReminders(api, { now: at('2026-12-10'), send: noPush });
    expect(api.sent()).toHaveLength(4);
  });
});

describe('véspera do evento', () => {
  it('só quem confirmou presença no evento de amanhã', async () => {
    const api = memoryApi({
      operators: byId(person('a'), person('b')),
      events: byId({ $id: 'e1', title: 'Missão', date: '2026-12-11T13:00:00Z' }, { $id: 'e2', title: 'Depois', date: '2026-12-20T13:00:00Z' }),
      participations: byId({ $id: 'p1', event: 'e1', operator: 'a', status: true }, { $id: 'p2', event: 'e1', operator: 'b', status: false }),
    });
    await eventReminders(api, { now: at('2026-12-10'), send: noPush });
    expect(titles(api)).toEqual(['a: Missão amanhã']);
  });
});

describe('prazos da escola', () => {
  const passed = (operator) => ['fta', 'sar', 'rescom'].map((category) => ({ $id: `${operator}-${category}`, operator, category, semester: '2026.2', passed: true }));

  it('na recuperação avisa só quem tem módulo pendente; fora das datas, nada', async () => {
    const api = memoryApi({ operators: byId(person('a'), person('b'), person('v', 'visitor')), school_answers: byId(...passed('a')) });
    expect(await schoolReminders(api, { now: at('2027-01-10'), send: noPush })).toBe(0);
    await schoolReminders(api, { now: at('2027-01-24'), send: noPush });
    expect(titles(api)).toEqual(['b: Recuperação terminando']);
  });

  it('na abertura do semestre avisa quem faz a escola', async () => {
    const api = memoryApi({ operators: byId(person('a'), person('v', 'visitor')) });
    await schoolReminders(api, { now: at('2027-02-01'), send: noPush });
    expect(titles(api)).toEqual(['a: Provas do semestre liberadas']);
  });
});
