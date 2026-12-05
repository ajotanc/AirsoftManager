// Cargos configuráveis (Configurações > Cargos e permissões): criar, editar e apagar cargos. A tabela `roles` só a função escreve.
import { isValidRoleKey, sanitizeCapabilities } from '../../shared/capabilities.js';
import { isSubset, labelsFor, loadRole, roleCapabilities, whoIs } from '../../shared/permissions.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });
const BATCH = 10;

const membersOf = (api, key) => api.listAll('operators', equal('role', key), { method: 'select', values: ['$id'] });

/**
 * role.save: cria (chave nova) ou edita (chave existente) um cargo. Quem edita só concede capacidades que ele mesmo tem, e não mexe num
 * cargo que tenha capacidade acima da dele. O Administrador é travado. Ao salvar, os rótulos de todos os que têm o cargo são atualizados.
 */
export async function roleSave({ api, userId, payload }) {
  const me = await whoIs(api, userId);
  if (!me.capabilities.has('roles.manage')) return forbidden();

  const { key, name, description } = payload ?? {};
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) return fail(400, 'invalid_name', 'Dê um nome ao cargo (até 80 caracteres).');
  const capabilities = sanitizeCapabilities(payload?.capabilities);
  if (!isSubset(capabilities, me.capabilities)) return fail(403, 'privilege', 'Você só pode conceder capacidades que você mesmo tem.');
  const data = { name: name.trim(), description: String(description ?? '').trim().slice(0, 255), capabilities, limited: payload?.limited === true };

  const existing = await loadRole(api, key);
  let role;
  if (existing) {
    if (existing.locked) return fail(409, 'locked', 'O cargo Administrador é travado: tem sempre todas as capacidades.');
    if (!isSubset(roleCapabilities(existing), me.capabilities)) return forbidden();
    role = await api.update('roles', key, data);
  } else {
    if (!isValidRoleKey(key)) return fail(400, 'invalid_key', 'A chave do cargo usa letras minúsculas, números e "_", começando por letra.');
    role = await api.create('roles', { ...data, system: false, locked: false }, [], key);
  }

  const members = await membersOf(api, key);
  for (let i = 0; i < members.length; i += BATCH) {
    await Promise.all(members.slice(i, i + BATCH).map((member) => api.setLabels(member.$id, labelsFor(key, capabilities)).catch((error) => {
      if (error.status !== 404) throw error; // operador sem conta (linha órfã)
    })));
  }
  return { status: 200, body: { ok: true, role, updated: members.length } };
}

/** role.delete: apaga um cargo que não é do sistema, não é travado e não está em uso. */
export async function roleDelete({ api, userId, payload }) {
  const me = await whoIs(api, userId);
  if (!me.capabilities.has('roles.manage')) return forbidden();

  const role = await loadRole(api, payload?.key);
  if (!role) return fail(404, 'not_found', 'Cargo não encontrado.');
  if (role.locked || role.system) return fail(409, 'protected', 'Este cargo é do sistema e não pode ser apagado.');
  if (!isSubset(roleCapabilities(role), me.capabilities)) return forbidden();

  const members = await membersOf(api, role.$id);
  if (members.length > 0) return fail(409, 'in_use', `Há ${members.length} operador(es) neste cargo. Mude o cargo deles antes de apagar.`);

  await api.remove('roles', role.$id);
  return { status: 200, body: { ok: true } };
}
