// Inscrição dos aparelhos, comunicados da Central e aniversariantes do dia.
import { hasCapability } from '../../shared/permissions.js';
import { activeOperators, idOf, notify, rowId } from '../../shared/notify.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const text = (value, max) => (typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : null);

// a função envia requisições para o endereço que o aparelho informa: só os serviços de push dos navegadores são aceitos
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
export const isPushEndpoint = (value) => {
  if (typeof value !== 'string' || value.length > 1000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
};

/** push.subscribe: liga o aparelho a quem está logado (se outra pessoa usou o mesmo aparelho, passa para a atual). */
export async function pushSubscribe({ api, userId, payload }) {
  const { endpoint, keys } = payload ?? {};
  const p256dh = text(keys?.p256dh, 150);
  const auth = text(keys?.auth, 50);
  if (!isPushEndpoint(endpoint) || !p256dh || !auth) return fail(400, 'invalid_payload', 'Inscrição de notificação inválida.');
  const id = rowId(endpoint);
  const data = { operator: userId, endpoint, p256dh, auth };
  try {
    await api.create('push_subscriptions', data, [], id);
  } catch (error) {
    if (error.status !== 409) throw error;
    await api.update('push_subscriptions', id, data);
  }
  return { status: 200, body: { ok: true } };
}

export async function pushUnsubscribe({ api, userId, payload }) {
  if (!isPushEndpoint(payload?.endpoint)) return fail(400, 'invalid_payload', 'Inscrição de notificação inválida.');
  const id = rowId(payload.endpoint);
  const row = await api.get('push_subscriptions', id, { method: 'select', values: ['*', 'operator.$id'] }).catch((error) => {
    if (error.status !== 404) throw error;
    return null;
  });
  if (row && idOf(row.operator) === userId) await api.remove('push_subscriptions', id);
  return { status: 200, body: { ok: true } };
}

/** broadcast.notify: comunicado escrito (ou gerado) na Central, enviado a todos os ativos. */
export async function broadcastNotify({ api, userId, payload }, send) {
  if (!(await hasCapability(api, userId, 'broadcast.generate'))) return forbidden();
  const title = text(payload?.title, 80);
  const body = text(payload?.body, 300);
  const url = payload?.url ?? '/dashboard';
  if (!title || !body) return fail(400, 'invalid_payload', 'A notificação precisa de título e de uma mensagem com até 300 caracteres.');
  // só caminhos do próprio app
  if (typeof url !== 'string' || !/^\/(?!\/)[\w\-/]*$/.test(url)) return fail(400, 'invalid_payload', 'Endereço inválido.');
  const recipients = (await activeOperators(api)).map((operator) => operator.$id);
  return { status: 200, body: { ok: true, ...(await notify(api, recipients, { title, body, url }, send)) } };
}

/** Rotina diária: avisa o aniversariante do dia e o restante do time. */
export async function birthdays(api, { now = new Date(), send } = {}) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
  const active = await activeOperators(api);
  const celebrating = active.filter((operator) => operator.birth_date?.slice(5, 10) === today.slice(5));
  for (const person of celebrating) {
    const name = person.codename || person.name;
    const url = `/happy-birthday/${person.$id}`;
    await notify(api, [person.$id], { title: 'Feliz aniversário! 🎂', body: `${name}, o time deseja muitas missões e vitórias.`, url, key: `birthday:${today}` }, send);
    await notify(api, active.filter((operator) => operator.$id !== person.$id).map((operator) => operator.$id),
      { title: 'Aniversariante do dia 🎂', body: `Hoje é aniversário de ${name}. Deixe os parabéns!`, url, key: `birthday:${today}:${person.$id}` }, send);
  }
  return { birthdays: celebrating.length };
}
