// Notas dos companheiros e a página pública de verificação de equipamento.
const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
const ok = (body = {}) => ({ status: 200, body: { ok: true, ...body } });
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });
const idOf = (value) => (value && typeof value === 'object' ? value.$id : value);
const notFound = (error) => {
  if (error.status === 404) return null;
  throw error;
};

// mesmas habilidades de SKILL_ATTRIBUTES (src/constants/airsoft.ts); src/services/rating.parity.test.ts garante que não divergem
export const SKILL_FIELDS = ['honor', 'aim', 'tactics', 'communication', 'mobility', 'stealth'];

/** rating.save: o operador dá (ou refaz) a nota a um companheiro. Uma nota por par votante/alvo, de 1 a 5 em cada habilidade. */
export async function ratingSave({ api, userId, payload }) {
  const { target } = payload ?? {};
  let attributes = payload?.attributes;
  if (typeof attributes === 'string') {
    try { attributes = JSON.parse(attributes); } catch { attributes = null; }
  }
  if (typeof target !== 'string' || !attributes || typeof attributes !== 'object') return fail(400, 'invalid_payload', 'Envie o companheiro e as notas.');
  if (target === userId) return fail(400, 'self_rating', 'Você não pode avaliar a si mesmo.');
  if (!(await api.get('operators', target).catch(notFound))) return fail(404, 'target_not_found', 'Operador não encontrado.');

  const clean = {};
  for (const field of SKILL_FIELDS) {
    const value = attributes[field];
    if (!Number.isInteger(value) || value < 1 || value > 5) return fail(400, 'invalid_rating', 'Cada habilidade recebe uma nota inteira de 1 a 5.');
    clean[field] = value;
  }

  const data = { attributes: JSON.stringify(clean) };
  const [existing] = await api.listAll('skill_ratings', equal('voter', userId), equal('target', target));
  const rating = existing ? await api.update('skill_ratings', existing.$id, data) : await api.create('skill_ratings', { voter: userId, target, ...data });
  return ok({ rating });
}

/** rating.delete: o votante retira a própria nota. */
export async function ratingDelete({ api, userId, payload }) {
  const { ratingId } = payload ?? {};
  if (typeof ratingId !== 'string') return fail(400, 'invalid_payload', 'Envie a nota.');
  const rating = await api.get('skill_ratings', ratingId).catch(notFound);
  if (!rating) return fail(404, 'not_found', 'Nota não encontrada.');
  if (idOf(rating.voter) !== userId) return forbidden();
  await api.remove('skill_ratings', ratingId);
  return ok();
}

/** arsenal.verify: página pública do QR do equipamento (quem achou a arma perdida). Só devolve o necessário para entrar em contato. */
export async function arsenalVerify({ api, payload }) {
  const { arsenalId } = payload ?? {};
  if (typeof arsenalId !== 'string') return fail(400, 'invalid_payload', 'Envie o equipamento.');
  const weapon = await api.get('arsenals', arsenalId, { method: 'select', values: ['*', 'operator.codename', 'operator.phone'] }).catch(notFound);
  if (!weapon) return fail(404, 'not_found', 'Equipamento não encontrado.');
  const { name, type, fps, joule, invoice, operator } = weapon;
  return ok({ weapon: { name, type, fps, joule, invoice, operator: { codename: operator?.codename, phone: operator?.phone } } });
}
