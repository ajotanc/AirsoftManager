// Quem pode o quê: o cargo do operador (operators.role) aponta para uma linha da tabela `roles`, que lista as capacidades dele.
// Toda checagem da função pergunta por CAPACIDADE (ex.: "events.manage"), nunca pelo nome do cargo. Assim o cargo é configurável em Configurações.
import { CAPABILITY_KEYS, capabilityLabel, sanitizeCapabilities } from './capabilities.js';

const notFound = (error) => {
  if (error.status === 404) return null;
  throw error;
};

export const loadRole = (api, key) => (typeof key === 'string' && key ? api.get('roles', key).catch(notFound) : Promise.resolve(null));

/** Capacidades do cargo. O cargo travado (Administrador) sempre tem todas, mesmo se a linha estiver errada. */
export const roleCapabilities = (role) => (role?.locked ? [...CAPABILITY_KEYS] : sanitizeCapabilities(role?.capabilities));

/** Cargo e capacidades de um operador. Sem cadastro ou com cargo desconhecido, não pode nada. */
export async function whoIs(api, userId) {
  const operator = await api.get('operators', userId).catch(notFound);
  const role = operator ? await loadRole(api, operator.role) : null;
  return { exists: !!operator, role: operator?.role ?? null, capabilities: new Set(roleCapabilities(role)) };
}

export const hasCapability = async (api, userId, capability) => (await whoIs(api, userId)).capabilities.has(capability);

/** Verdadeiro se TODA capacidade de `inner` também está em `outer` (quem está acima pode mexer em quem está abaixo, nunca o contrário). */
export const isSubset = (inner, outer) => [...inner].every((capability) => outer.has(capability));

/**
 * Rótulos da conta no Appwrite: uma por capacidade (as permissões das tabelas leem esses) e o próprio cargo, quando a chave serve de rótulo
 * (rótulo só aceita letras e números; chave com "_" fica sem o rótulo do cargo).
 */
export const labelsFor = (roleKey, capabilities) => [...(/^[a-zA-Z0-9]{1,36}$/.test(roleKey) ? [roleKey] : []), ...[...capabilities].map(capabilityLabel)];

/** Grava os rótulos da conta conforme o cargo atual dele. */
export async function syncLabels(api, userId, roleKey) {
  await api.setLabels(userId, labelsFor(roleKey, roleCapabilities(await loadRole(api, roleKey))));
}
