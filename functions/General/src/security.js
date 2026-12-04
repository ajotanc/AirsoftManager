// Escritas que o app não pode fazer direto no banco: cargo e status do operador, cadastro, perfil e cobranças.
// O cargo fica em operators.role (só esta função escreve); as capacidades dele (tabela roles) viram rótulos da conta, que as permissões das tabelas leem.
import { hasCapability, isSubset, loadRole, roleCapabilities, syncLabels, whoIs } from './permissions.js';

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

/**
 * payment.create: cria uma cobrança. O operador só cria para si mesmo e nunca como "paga"; financeiro/admin cria para qualquer um.
 * payment.receipt: envia o comprovante (o status volta para "pendente"); o dono ou o financeiro.
 */
// o operador só cria cobrança de si mesmo e só destas categorias (mensalidade avulsa e as demais são do financeiro)
const OWNER_PAYMENT_CATEGORIES = ['enrollment', 'goal', 'tournament_registration'];
const OWNER_PAYMENT_FIELDS = ['amount', 'status', 'category', 'reference', 'receipt_url', 'operator', 'goal', 'tournament', 'due_date', 'description'];
const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);
const validMoney = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 100000;
const notFound = (error) => {
  if (error.status === 404) return null;
  throw error;
};

/**
 * Valor que o operador pode pagar, decidido no servidor: matrícula = mensalidade da equipe; inscrição de torneio = preço do torneio;
 * meta = o valor que ele escolheu (positivo), para uma meta que existe.
 */
async function ownerPaymentAmount(api, data) {
  if (data.category === 'tournament_registration') {
    const tournament = await api.get('tournaments', idOf(data.tournament)).catch(notFound);
    if (!tournament) return { error: fail(404, 'tournament_not_found', 'Torneio não encontrado.') };
    if (!tournament.is_paid) return { error: fail(400, 'free_tournament', 'Este torneio é gratuito.') };
    return { amount: tournament.price };
  }
  if (data.category === 'goal') {
    if (!(await api.get('goals', idOf(data.goal)).catch(notFound))) return { error: fail(404, 'goal_not_found', 'Meta não encontrada.') };
    return { amount: data.amount };
  }
  const fee = Number.parseFloat(process.env.MONTHLY_FEE);
  return { amount: Number.isFinite(fee) && fee > 0 ? fee : data.amount };
}

export async function paymentCreate({ api, userId, payload }) {
  const data = payload?.data;
  if (!data || typeof data !== 'object') return fail(400, 'invalid_payload', 'Envie a cobrança.');
  const finance = await hasCapability(api, userId, 'finance.manage');
  const owner = data.operator === userId;
  if (!finance && !owner) return forbidden();

  let row = { ...data, status: data.status };
  if (!finance) {
    if (!OWNER_PAYMENT_CATEGORIES.includes(data.category)) return fail(400, 'invalid_category', 'Categoria de cobrança inválida.');
    const { amount, error } = await ownerPaymentAmount(api, data);
    if (error) return error;
    if (!validMoney(amount)) return fail(400, 'invalid_amount', 'Valor inválido.');
    row = Object.fromEntries(Object.entries({ ...data, amount }).filter(([key]) => OWNER_PAYMENT_FIELDS.includes(key)));
    // nunca já "paga": só o financeiro confirma
    row.status = data.status === 'pending' ? 'pending' : 'created';
  }

  // a cobrança é lida só pelo dono (e pelo financeiro/admin, pela permissão da tabela)
  const payment = await api.create('payments', row, [`read("user:${data.operator}")`], payload.paymentId);
  return ok({ payment });
}

export async function paymentReceipt({ api, userId, payload }) {
  const { paymentId, receiptUrl } = payload ?? {};
  if (typeof paymentId !== 'string' || typeof receiptUrl !== 'string') return fail(400, 'invalid_payload', 'Envie o pagamento e o comprovante.');
  const payment = await api.get('payments', paymentId, { method: 'select', values: ['*', 'operator.$id'] });
  const owner = (payment.operator?.$id ?? payment.operator) === userId;
  if (!owner && !(await hasCapability(api, userId, 'finance.manage'))) return forbidden();
  if (payment.status === 'paid') return fail(409, 'already_paid', 'Este pagamento já foi confirmado.');

  const updated = await api.update('payments', paymentId, { receipt_url: receiptUrl, status: 'pending' });
  return ok({ payment: updated });
}
