// Escritas que o app não pode fazer direto no banco: cargo e status do operador, cadastro e perfil.
// O cargo fica em operators.role (só esta função escreve); as capacidades dele (tabela roles) viram rótulos da conta, que as permissões das tabelas leem.
import { isSubset, loadRole, roleCapabilities, syncLabels, whoIs } from '../../shared/permissions.js';
import { notify, quietly, withCapability } from '../../shared/notify.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const ok = (body = {}) => ({ status: 200, body: { ok: true, ...body } });

const SELF_REGISTER_ROLES = ['recruit', 'visitor'];
// colunas que o próprio operador pode gravar no cadastro e no perfil. Qualquer outra (papel, status, nota, cursos, XP, relações, metadados)
// é descartada, inclusive as colunas que forem criadas no futuro: para liberar uma coluna nova, adicione-a aqui.
export const PROFILE_FIELDS = new Set([
  'name', 'codename', 'birth_date', 'phone', 'instagram', 'shirt_size', 'category', 'experience', 'referral_source', 'number_fdba', 'avatar',
  'media_consent', 'terms_accepted', 'terms_accepted_at', 'consent_accepted_at', 'consent_version', 'quote', 'is_donor', 'featured_badges',
  'profession', 'availability', 'team',
]);

// dados pessoais e de saúde: ficam em operator_private, que só o dono, admin, administrativo e eventos leem (telefone e Instagram seguem públicos: contato da equipe)
export const PRIVATE_FIELDS = new Set([
  'identity', 'general_registration', 'blood_type', 'mother_name', 'father_name', 'cep', 'address', 'address_number', 'neighborhood', 'city', 'state',
  'health_plan', 'health_plan_name', 'health_plan_number', 'emergency_contact', 'emergency_contact_phone', 'allergies', 'continuous_medication', 'medication_details',
]);

const split = (data) => {
  const cleaned = clean(data);
  const pick = (wanted) => Object.fromEntries(Object.entries(cleaned).filter(([key]) => PRIVATE_FIELDS.has(key) === wanted));
  return { open: pick(false), secret: pick(true) };
};

/** Grava os dados pessoais do operador (cria a linha na primeira vez; só o dono a lê, além dos papéis na permissão da tabela). */
const savePrivate = async (api, operatorId, secret) => {
  if (Object.keys(secret).length === 0) return {};
  try {
    return await api.update('operator_private', operatorId, secret);
  } catch (error) {
    if (error.status !== 404) throw error;
    return await api.create('operator_private', secret, [`read("user:${operatorId}")`], operatorId);
  }
};

const visible = (row) => Object.fromEntries(Object.entries(row ?? {}).filter(([key]) => PRIVATE_FIELDS.has(key)));

const clean = (data) => Object.fromEntries(Object.entries(data ?? {}).filter(([key]) => PROFILE_FIELDS.has(key) || PRIVATE_FIELDS.has(key)));

/** operator.register: cria o operador da conta recém-criada. O papel só pode ser recruta ou visitante, e o status começa desativado. */
export async function operatorRegister({ api, userId, payload }) {
  const { role, data } = payload ?? {};
  if (!SELF_REGISTER_ROLES.includes(role)) return fail(400, 'invalid_role', 'Papel de cadastro inválido.');
  if ((await whoIs(api, userId)).exists) return fail(409, 'already_registered', 'Esta conta já tem cadastro.');

  const { open, secret } = split(data);
  const operator = await api.create('operators', { ...open, role, status: false, rating: 0 }, [], userId);
  const saved = await savePrivate(api, userId, secret);
  await syncLabels(api, userId, role);
  await quietly(`cadastro de ${userId}`, async () => notify(api, await withCapability(api, 'operators.manage'), {
    title: 'Novo cadastro para aprovar',
    body: `${open.codename || open.name || 'Alguém'} se cadastrou como ${(await loadRole(api, role))?.name ?? role} e aguarda aprovação.`,
    url: '/management/operators?status=inactive',
    key: `register:${userId}`,
  }));
  return ok({ operator: { ...operator, ...visible(saved) } });
}

/** operator.save: o próprio operador grava o perfil (sem papel, status, nota, XP nem relações). */
export async function operatorSave({ api, userId, payload }) {
  if (!(await whoIs(api, userId)).exists) return fail(404, 'not_registered', 'Complete o cadastro antes de editar o perfil.');
  const { open, secret } = split(payload?.data);
  const [operator, saved] = await Promise.all([
    Object.keys(open).length ? api.update('operators', userId, open) : api.get('operators', userId),
    savePrivate(api, userId, secret),
  ]);
  return ok({ operator: { ...operator, ...visible(saved) } });
}

/**
 * operator.manage: gestão de operadores (capacidade operators.manage). Ninguém mexe em quem tem mais poder que ele e só atribui cargos
 * cujas capacidades ele mesmo tem (o Administrador, que tem todas, atribui qualquer um).
 */
export async function operatorManage({ api, userId, payload }) {
  const { operatorId, data } = payload ?? {};
  if (typeof operatorId !== 'string' || typeof data !== 'object' || !data) return fail(400, 'invalid_payload', 'Envie o operador e os dados.');
  const caller = await whoIs(api, userId);
  if (!caller.capabilities.has('operators.manage')) return forbidden();

  const target = await whoIs(api, operatorId);
  if (!target.exists) return fail(404, 'not_found', 'Operador não encontrado.');
  if (!isSubset(target.capabilities, caller.capabilities)) return forbidden();

  const changes = {};
  for (const key of ['rating', 'courses', 'status']) if (key in data) changes[key] = data[key];
  if ('role' in data) {
    const role = await loadRole(api, data.role);
    if (!role) return fail(400, 'invalid_role', 'Cargo inválido.');
    if (!isSubset(roleCapabilities(role), caller.capabilities)) return forbidden();
    changes.role = data.role;
  }

  const operator = await api.update('operators', operatorId, changes);
  if (changes.role) await syncLabels(api, operatorId, changes.role);
  return ok({ operator });
}
