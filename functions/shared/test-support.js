// Só para os testes: a tabela `roles` com os cargos padrão, no formato que a função lê.
import { DEFAULT_ROLES } from './capabilities.js';

export const ROLE_ROWS = Object.fromEntries(DEFAULT_ROLES.map((role) => [role.key, { $id: role.key, name: role.name, capabilities: [...role.capabilities], system: role.system, locked: role.locked }]));

/** Banco falso em memória: `equal` e `notEqual` filtram; criar com id repetido dá 409, como no Appwrite. */
export function memoryApi(tables = {}) {
  const rows = { roles: ROLE_ROWS, notifications: {}, push_subscriptions: {}, ...tables };
  const value = (item) => (item && typeof item === 'object' ? item.$id : item);
  const matches = (row, { method, attribute, values }) =>
    method === 'equal' ? values.includes(value(row[attribute])) : method === 'notEqual' ? !values.includes(value(row[attribute])) : true;
  return {
    rows,
    sent: () => Object.values(rows.notifications),
    listAll: async (table, ...queries) => Object.values(rows[table] ?? {}).filter((row) => queries.every((query) => matches(row, query))),
    get: async (table, id) => {
      const row = rows[table]?.[id];
      if (!row) throw Object.assign(new Error('not found'), { status: 404 });
      return row;
    },
    create: async (table, data, _permissions, id) => {
      const key = !id || id === 'unique()' ? `n${Object.keys(rows[table] ?? {}).length}` : id;
      if (rows[table]?.[key]) throw Object.assign(new Error('exists'), { status: 409 });
      rows[table] = { ...rows[table], [key]: { $id: key, ...data } };
      return rows[table][key];
    },
    update: async (table, id, data) => {
      if (!rows[table]?.[id]) throw Object.assign(new Error('not found'), { status: 404 });
      return (rows[table][id] = { ...rows[table][id], ...data });
    },
    setLabels: async () => {},
  };
}

export const byId = (...list) => Object.fromEntries(list.map((row) => [row.$id, row]));
