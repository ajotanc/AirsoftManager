// Notificações: cada aviso vira uma linha em `notifications` (o sino do painel) e sai como push (Web Push/VAPID)
// para os aparelhos inscritos em `push_subscriptions`. Só recebe quem está ativo (operators.status = true), inclusive visitante.
import { createHash } from 'node:crypto';
import { roleCapabilities } from './permissions.js';

const equal = (attribute, ...values) => ({ method: 'equal', attribute, values });
export const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);
export const rowId = (...parts) => createHash('sha256').update(parts.join(':')).digest('hex').slice(0, 32);

export async function sendPush({ endpoint, p256dh, auth }, data) {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject = 'https://airsoft.ajotanc.com.br' } = process.env;
  if (!publicKey || !privateKey) return false;
  const { default: webpush } = await import('web-push');
  await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(data), { vapidDetails: { subject, publicKey, privateKey }, TTL: 86400, timeout: 5000 });
  return true;
}

export const activeOperators = (api) => api.listAll('operators', equal('status', true));

const activeWhere = async (api, accepts) => {
  const roles = new Set((await api.listAll('roles')).filter(accepts).map((role) => role.$id));
  return (await activeOperators(api)).filter((operator) => roles.has(operator.role)).map((operator) => operator.$id);
};
/** Ids dos operadores ativos cujo cargo tem a capacidade. */
export const withCapability = (api, capability) => activeWhere(api, (role) => roleCapabilities(role).includes(capability));
/** Ids dos operadores ativos com acesso completo (fora visitante e cargos limitados). */
export const members = (api) => activeWhere(api, (role) => !role.limited && role.$id !== 'visitor');

/** A ação principal já foi gravada: falha no aviso vai para o log e não vira erro na tela. */
export const quietly = async (label, send) => {
  try {
    return await send();
  } catch (error) {
    console.error(`aviso (${label}): ${error.message}`);
  }
};

/**
 * Avisa os operadores `recipients` (ids; os inativos são ignorados). Com `key`, o mesmo aviso nunca é repetido para a mesma pessoa.
 * Falha de envio em um aparelho não interrompe os demais.
 */
export async function notify(api, recipients, { title, body, url = '/dashboard', key }, send = sendPush) {
  const active = new Set((await activeOperators(api)).map((operator) => operator.$id));
  const targets = [...new Set(recipients)].filter((id) => active.has(id));
  if (targets.length === 0) return { notified: 0, pushed: 0 };
  const subscriptions = await api.listAll('push_subscriptions', { method: 'select', values: ['*', 'operator.$id'] });
  let notified = 0;
  let pushed = 0;
  const deliver = async (operator) => {
    const own = ['read', 'update', 'delete'].map((action) => `${action}("user:${operator}")`);
    try {
      await api.create('notifications', { operator, title, body: body.slice(0, 500), url, read: false }, own, key ? rowId(key, operator) : 'unique()');
    } catch (error) {
      if (error.status === 409) return; // já avisado
      throw error;
    }
    notified++;
    for (const subscription of subscriptions.filter((item) => idOf(item.operator) === operator)) {
      try {
        if (await send(subscription, { title, body, url })) pushed++;
      } catch (error) {
        // 404/410: o aparelho cancelou a inscrição
        if (error.statusCode === 404 || error.statusCode === 410) await api.remove('push_subscriptions', subscription.$id).catch(() => {});
        else console.error(`push ${subscription.$id}: ${error.message}`);
      }
    }
  };
  // em lotes: o time inteiro precisa caber no tempo da execução
  for (let i = 0; i < targets.length; i += 10) await Promise.all(targets.slice(i, i + 10).map(deliver));
  return { notified, pushed };
}

