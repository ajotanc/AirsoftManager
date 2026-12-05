// XP, nível, prestígio e insígnias: gravados SÓ aqui, na tabela operator_progress (o app não consegue escrever nela).
import { BADGE_XP, computeBadges } from './badges-rules.js';
import { applyXp, filterSemester } from './school-rules.js';
import { notify, quietly } from './notify.js';

const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });
const EMPTY = { xp: 0, level: 1, prestige: 0, badges: [] };

export async function getProgress(api, operatorId) {
  try {
    const row = await api.get('operator_progress', operatorId);
    return { xp: row.xp ?? 0, level: row.level ?? 1, prestige: row.prestige ?? 0, badges: row.badges ?? [] };
  } catch (error) {
    if (error.status === 404) return { ...EMPTY };
    throw error;
  }
}

/** Grava (cria se ainda não existir) a linha de progresso do operador; o id da linha é o id do operador. */
export async function saveProgress(api, operatorId, data) {
  try {
    await api.update('operator_progress', operatorId, data);
  } catch (error) {
    if (error.status !== 404) throw error;
    await api.create('operator_progress', data, [], operatorId);
  }
  return data;
}

/** Avisa o próprio operador quando sobe de nível ou ganha insígnia. */
const celebrate = (api, operatorId, before, after) => quietly(`progresso de ${operatorId}`, async () => {
  if (after.prestige > before.prestige || after.level > before.level) {
    await notify(api, [operatorId], { title: 'Subiu de nível ⬆️', body: `Você chegou ao nível ${after.level}.`, url: '/dashboard', key: `level:${after.prestige}:${after.level}` });
  }
  const earned = after.badges.filter((badge) => !before.badges.includes(badge));
  if (earned.length) {
    const body = earned.length === 1 ? 'Você conquistou uma nova insígnia.' : `Você conquistou ${earned.length} novas insígnias.`;
    await notify(api, [operatorId], { title: 'Nova insígnia 🎖️', body, url: '/dashboard', key: `badges:${[...earned].sort().join(',')}` });
  }
});

/** Soma XP (e sobe nível/prestígio). `badges` opcional: lista final de insígnias a gravar junto. */
export async function grantXp(api, operatorId, amount, badges) {
  const current = await getProgress(api, operatorId);
  const next = applyXp({ ...current, badges: badges ?? current.badges }, amount);
  await saveProgress(api, operatorId, next);
  await celebrate(api, operatorId, current, next);
  return next;
}

/**
 * Recalcula as insígnias do operador a partir dos dados do banco e grava as novas (+50 XP cada).
 * Devolve { progress, newBadges }.
 */
export async function syncBadges(api, operatorId) {
  const [row, progress, personal] = await Promise.all([
    api.get('operators', operatorId, { method: 'select', values: ['*', 'arsenal.*', 'loadout.*'] }),
    getProgress(api, operatorId),
    // tipo sanguíneo, contato de emergência etc. ficam em operator_private; sem a linha, o operador ainda não preencheu
    api.get('operator_private', operatorId).catch((error) => {
      if (error.status === 404) return {};
      throw error;
    }),
  ]);
  const operator = { ...row, ...personal };

  const [ratings, payments, vehicles, guests, maintenances, attendedSchedules, ledSchedules, schoolAnswers] = await Promise.all([
    api.listAll('skill_ratings', equal('target', operatorId)),
    api.listAll('payments', equal('operator', operatorId)),
    api.listAll('vehicles', equal('driver', operatorId)),
    api.listAll('visitors', equal('operator', operatorId)),
    api.listAll('maintenance', equal('operator', operatorId)),
    api.listAll('schedules', { method: 'contains', attribute: 'attended', values: [operatorId] }),
    api.listAll('schedules', equal('leader', operatorId), { method: 'select', values: ['*', 'operators.$id', 'leader.$id'] }),
    api.listAll('school_answers', equal('operator', operatorId)),
  ]);

  const carpools = vehicles.length
    ? await api.listAll('carpools', { method: 'equal', attribute: 'vehicle', values: vehicles.map((v) => v.$id) })
    : [];
  const schedules = [...new Map([...attendedSchedules, ...ledSchedules].map((s) => [s.$id, s])).values()];

  const earned = computeBadges({
    operator, progress, ratings, payments, vehicles, carpools, guests, maintenances, schedules,
    schoolAnswers: filterSemester(schoolAnswers),
  });

  const newBadges = earned.filter((badge) => !progress.badges.includes(badge));
  const next = applyXp({ ...progress, badges: earned }, newBadges.length * BADGE_XP);
  await saveProgress(api, operatorId, next);
  await celebrate(api, operatorId, progress, next);

  return { progress: next, newBadges };
}
