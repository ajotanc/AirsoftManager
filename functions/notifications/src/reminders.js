// Lembretes do cron diário: mensalidade, véspera de evento e prazos da escola.
import { idOf, members, notify, quietly, withCapability } from '../../shared/notify.js';
import { getSemesterInfo, missingCategories } from '../../shared/school-rules.js';

const equal = (attribute, ...values) => ({ method: 'equal', attribute, values });
// a Bahia segue o horário de Brasília
const dayOf = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(date));
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/** Mensalidade em aberto: 3 dias antes, no dia, no dia seguinte e depois a cada semana, por um mês. */
export async function feeReminders(api, { now = new Date(), send } = {}) {
  const open = await api.listAll('payments', equal('category', 'monthly_fee'), equal('status', 'created', 'overdue'), { method: 'select', values: ['*', 'operator.$id'] });
  const today = dayOf(now);
  const groups = new Map();
  for (const payment of open) {
    if (!payment.due_date) continue;
    const left = daysBetween(today, dayOf(payment.due_date));
    const late = left < 0 && left >= -29 && (-left - 1) % 7 === 0;
    if (left !== 3 && left !== 0 && !late) continue;
    const id = `${payment.reference}:${left}`;
    if (!groups.has(id)) groups.set(id, { reference: payment.reference, left, operators: [] });
    groups.get(id).operators.push(idOf(payment.operator));
  }
  for (const [id, { reference, left, operators }] of groups) {
    const [title, when] = left > 0 ? ['Mensalidade vencendo', 'vence em 3 dias'] : left === 0 ? ['Mensalidade vence hoje', 'vence hoje'] : ['Mensalidade atrasada', 'está atrasada'];
    await notify(api, operators, { title, body: `A mensalidade ${reference} ${when}.`, url: '/administrative/finance/payments', key: `fee:${id}` }, send);
  }
  return groups.size;
}

/** Véspera do evento: lembra quem confirmou presença. */
export async function eventReminders(api, { now = new Date(), send } = {}) {
  const tomorrow = dayOf(new Date(now.getTime() + 86400000));
  const upcoming = await api.listAll('events', { method: 'greaterThan', attribute: 'date', values: [new Date(now.getTime() - 86400000).toISOString()] });
  const events = upcoming.filter((event) => !event.is_finished && dayOf(event.date) === tomorrow);
  for (const event of events) {
    const confirmed = await api.listAll('participations', equal('event', event.$id), equal('status', true), { method: 'select', values: ['*', 'operator.$id'] });
    await notify(api, confirmed.map((row) => idOf(row.operator)), {
      title: 'Missão amanhã',
      body: [event.title, event.startTime, event.location].filter(Boolean).join(' · '),
      url: `/events/${event.$id}`,
      key: `eve:${event.$id}:${tomorrow}`,
    }, send);
  }
  return events.length;
}

// mês-dia → aviso da escola
const SCHOOL_DATES = {
  '02-01': { title: 'Provas do semestre liberadas', body: 'A avaliação da escola está aberta.', url: '/administrative/school' },
  '01-01': { title: 'Recuperação aberta', body: 'Há módulos pendentes: faça a prova de recuperação em janeiro.', url: '/administrative/school/recovery', recovery: true },
  '01-24': { title: 'Recuperação terminando', body: 'Falta uma semana para o fim da recuperação.', url: '/administrative/school/recovery', recovery: true },
};
SCHOOL_DATES['08-01'] = SCHOOL_DATES['02-01'];
SCHOOL_DATES['07-01'] = { ...SCHOOL_DATES['01-01'], body: 'Há módulos pendentes: faça a prova de recuperação em julho.' };
SCHOOL_DATES['07-24'] = SCHOOL_DATES['01-24'];

/** Abertura das provas (fevereiro e agosto) e da recuperação (janeiro e julho), com um aviso na última semana. */
export async function schoolReminders(api, { now = new Date(), send } = {}) {
  const today = dayOf(now);
  const notice = SCHOOL_DATES[today.slice(5)];
  if (!notice) return 0;
  let recipients = await withCapability(api, 'school.view');
  if (notice.recovery) {
    const { label } = getSemesterInfo(now);
    // a prova de recuperação é gravada em janeiro/julho com o semestre que acabou: vale a coluna semester
    const answers = await api.listAll('school_answers', equal('semester', label), { method: 'select', values: ['*', 'operator.$id'] });
    recipients = recipients.filter((id) => missingCategories(answers.filter((answer) => idOf(answer.operator) === id)).length > 0);
  } else {
    const full = new Set(await members(api));
    recipients = recipients.filter((id) => full.has(id));
  }
  const { title, body, url } = notice;
  return (await notify(api, recipients, { title, body, url, key: `school:${today}` }, send)).notified;
}

/** Tudo o que roda uma vez por dia; a falha de um lembrete não impede os outros. */
export async function reminders(api, options) {
  return {
    fees: await quietly('mensalidades', () => feeReminders(api, options)),
    events: await quietly('véspera', () => eventReminders(api, options)),
    school: await quietly('escola', () => schoolReminders(api, options)),
  };
}
