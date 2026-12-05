// Criação de linhas "do operador" (arsenal, loadout, veículo, notas, participações...): o Appwrite não confere quem é o dono da linha
// pela permissão, então a criação passa por aqui. Cada um só cria em seu próprio nome; quem altera/apaga depois é o dono (permissão da linha).
const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });

import { hasCapability } from '../../shared/permissions.js';
import { notify, quietly } from '../../shared/notify.js';

const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);

/**
 * Regra por tabela: `owner(api, data)` devolve o id do dono da linha; `manager` é a capacidade que também pode criar em nome de outro
 * (participação de evento, convidado). Arsenal, loadout, veículo e feedback são só do próprio usuário (a nota de habilidade e o convidado têm ação própria em access.js).
 */
const RULES = {
  arsenals: { owner: (_api, data) => idOf(data.operator) },
  loadouts: { owner: (_api, data) => idOf(data.operator) },
  vehicles: { owner: (_api, data) => idOf(data.driver) },
  feedbacks: { owner: (_api, data) => idOf(data.operator) },
  carpool_requests: { owner: (_api, data) => idOf(data.requester) },
  carpools: { owner: async (api, data) => idOf((await api.get('vehicles', idOf(data.vehicle)).catch(() => ({}))).driver) },
  // presença no mapa: o id da linha é o id do operador, então só cria a própria
  operator_presence: { owner: (_api, _data, rowId) => rowId },
  participations: { owner: (_api, data) => idOf(data.operator), manager: 'events.manage' },
  visitor_participations: { owner: async (api, data) => idOf((await api.get('visitors', idOf(data.guest)).catch(() => ({}))).operator), manager: 'events.manage' },
};

export const OWNED_TABLES = Object.keys(RULES);


/** Pedido de carona: avisa o motorista. */
const askDriver = (api, request) => quietly(`pedido de carona ${request.$id}`, async () => {
  const carpool = await api.get('carpools', idOf(request.carpool), { method: 'select', values: ['*', 'vehicle.*', 'event.$id', 'event.title'] });
  const driver = idOf(carpool.vehicle?.driver);
  if (!driver) return;
  const requester = await api.get('operators', idOf(request.requester));
  await notify(api, [driver], {
    title: 'Pedido de carona 🚗',
    body: `${requester.codename || requester.name} pediu uma vaga na sua carona${carpool.event?.title ? ` para ${carpool.event.title}` : ''}.`,
    url: carpool.event?.$id ? `/events/${carpool.event.$id}` : '/dashboard',
    key: `ride:${request.$id}`,
  });
});

/** row.create: cria a linha em nome do próprio usuário (ou de outro, se o papel permitir) e dá ao dono a permissão de alterar/apagar. */
export async function rowCreate({ api, userId, payload }) {
  const { table, rowId, data } = payload ?? {};
  const rule = RULES[table];
  if (!rule) return fail(400, 'invalid_table', 'Tabela inválida.');
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail(400, 'invalid_payload', 'Envie os dados.');

  const clean = Object.fromEntries(Object.entries(data).filter(([key]) => !key.startsWith('$')));
  const owner = await rule.owner(api, clean, rowId);
  if (!owner) return fail(400, 'invalid_owner', 'Informe de quem é este registro.');
  if (owner !== userId && !(rule.manager && (await hasCapability(api, userId, rule.manager)))) return fail(403, 'forbidden', 'Você só pode cadastrar em seu próprio nome.');
  if (rule.check && !rule.check(clean)) return fail(400, 'invalid_data', 'Dados inválidos para este cadastro.');

  const row = await api.create(table, clean, [`update("user:${owner}")`, `delete("user:${owner}")`], typeof rowId === 'string' ? rowId : undefined);
  if (table === 'carpool_requests') await askDriver(api, { ...clean, $id: row.$id });
  return { status: 200, body: { ok: true, row } };
}
