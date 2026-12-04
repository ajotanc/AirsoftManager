// Regras das insígnias, sem acesso a rede (testáveis). Porte de BadgeService.syncOperatorBadges (src/services/badge.ts).
// Diferenças deliberadas em relação ao app antigo:
//   - maestria de habilidade usa a MÉDIA dos votos (o app somava, por um erro de precedência: `sum || 0 / total`);
//   - cronogramas contam TODOS os do operador (o app só enxergava os do mês atual);
//   - insígnia da escola só para módulo APROVADO.
import { SCHOOL_CATEGORIES, getSemesterInfo, summarizeCategory } from './school-rules.js';

export const MIN_COMPLETE_UNIFORMS = 3;
export const MIN_VOTES_REQUIRED = 6;
export const SKILL_FIELDS = ['honor', 'aim', 'tactics', 'communication', 'mobility', 'stealth'];
export const UNIFORM_PMC = 3;
export const PMC_EXCEPTIONS = ['helmet', 'ski_mask'];
export const CORE_LOADOUT_KEYS = [
  'helmet', 'bonnie_hat', 'ski_mask', 'headset', 'combat_shirt', 'tactical_pants', 'tactical_vest', 'tactical_belt', 'gloves',
  'combat_boot', 'holster', 'walkie_talkie',
]; // knee_pads é opcional
export const BADGE_XP = 50;

export const XP_VALUES = { GAME: 100, MAINTENANCE: 200, PRESENCE: 25, COURSE: 400 };
export const XP_GUEST_CHECKIN = 25;
export const XP_PAYMENT = 50;
export const XP_PAYMENT_GOAL = 100;

export const LEVELS = [
  [1, 5, 'Iniciado em Campo'], [6, 10, 'Operador de Linha'], [11, 15, 'Especialista Urbano'], [16, 20, 'Batedor de Vanguarda'],
  [21, 25, 'Atirador Designado'], [26, 30, 'Estrategista de Setor'], [31, 35, 'Lobo da Floresta'], [36, 40, 'Mestre de Armas'],
  [41, 45, 'Veterano de Elite'], [46, 49, 'Sombra da Unidade'], [50, 50, 'O Fantasma'], [51, 55, 'Comandante de Campo'],
  [56, 60, 'Operador Black Ops'], [61, 65, 'Sentinela de Ferro'], [66, 70, 'Infiltrador Mestre'], [71, 75, 'Lenda do Asfalto'],
  [76, 80, 'General de Divisão'], [81, 85, 'Águia de Rapina'], [86, 90, 'Titã da Unidade'], [91, 95, 'Oráculo de Guerra'],
  [96, 99, 'Guardião do Êxodo'], [100, 100, 'O Mito de Platina'],
].map(([min, max, label]) => ({ min, max, label }));

const CATEGORIES = { 1: 'assault', 2: 'dmr', 3: 'sniper', 4: 'support' };

const slug = (label) => label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '_');
const daysBetween = (a, b) => Math.floor((new Date(a).getTime() - new Date(b).getTime()) / 86400000);
const localDay = (date) => new Date(new Date(date).getTime() - 3 * 3600000).toISOString().slice(5, 10); // MM-DD na Bahia
const localMonth = (date) => new Date(new Date(date).getTime() - 3 * 3600000).toISOString().slice(0, 7);

/** XP de um check-in, pelos tipos do evento (jogo, manutenção, presença, curso); sem tipo conhecido vale jogo. */
export function xpForEventTypes(types = []) {
  const map = { 1: XP_VALUES.GAME, 2: XP_VALUES.MAINTENANCE, 3: XP_VALUES.PRESENCE, 4: XP_VALUES.COURSE };
  return types.reduce((sum, type) => sum + (map[type] || 0), 0) || XP_VALUES.GAME;
}

/** Slugs das insígnias da escola do semestre atual. */
export function schoolBadgeSlugs(now = new Date()) {
  const info = getSemesterInfo(now);
  const semester = info.label.replace('.', '_');
  return {
    fta: `school_certified_fta_${semester}`,
    sar: `school_certified_sar_${semester}`,
    rescom: `school_certified_rescom_${semester}`,
    master: `school_tactical_master_${info.year}`,
  };
}

/**
 * Todas as insígnias que o operador merece agora (união com as já ganhas: insígnia não se perde).
 * ctx: { operator (com arsenal[] e loadout[]), progress ({ level, prestige, badges }), ratings[], payments[], vehicles[],
 *        carpools[], guests[], maintenances[], schedules[] (todos os do operador), schoolAnswers[] (semestre atual) }
 */
export function computeBadges(ctx, now = new Date()) {
  const { operator, progress } = ctx;
  const earned = new Set(progress.badges || []);
  const level = progress.level || 1;

  // 1. patente, avaliação e especialidade
  if (operator.rating >= 1) earned.add(`rating_star_${operator.rating}`);
  const rank = LEVELS.find((l) => level >= l.min && level <= l.max);
  if (rank) earned.add(`rank_${slug(rank.label)}`);
  const specialty = CATEGORIES[operator.category];
  if (specialty) earned.add(`specialty_${specialty}`);

  // 2. maestria (votos dos outros operadores)
  const ratings = ctx.ratings || [];
  if (ratings.length > 0) {
    const sums = {};
    for (const rating of ratings) {
      let attributes = {};
      try { attributes = JSON.parse(rating.attributes || '{}'); } catch { /* voto antigo ilegível: ignora */ }
      for (const [key, value] of Object.entries(attributes)) sums[key] = (sums[key] || 0) + Number(value || 0);
    }
    for (const field of SKILL_FIELDS) {
      const weighted = ((sums[field] || 0) / ratings.length) * Math.min(ratings.length / MIN_VOTES_REQUIRED, 1);
      if (weighted >= 4.5) earned.add(`master_${field}`);
    }
  }

  // 3. arsenal e loadout
  const arsenal = operator.arsenal || [];
  if (arsenal.length >= 5) earned.add('arsenal_collector');
  if (arsenal.some((a) => (a.fps || 0) > 400)) earned.add('high_power_unit');
  if (arsenal.some((a) => a.category === 3)) earned.add('certified_sniper');
  if (arsenal.some((a) => a.invoice)) earned.add('verified_arsenal');
  if (arsenal.some((a) => a.maintenance_at)) earned.add('armorer_apprentice');
  if (arsenal.length > 0 && arsenal.every((a) => !!a.maintenance_at)) earned.add('well_maintained');
  const secondaries = arsenal.filter((a) => a.is_secondary);
  if (secondaries.some((s) => s.maintenance_at && daysBetween(now, s.maintenance_at) <= 30)) earned.add('arsenal_backup_ready');
  if (secondaries.length >= 2) earned.add('arsenal_pistolero');

  const loadouts = operator.loadout || [];
  const completeSets = loadouts.filter((l) => CORE_LOADOUT_KEYS.every((key) => l[key] === true));
  if (completeSets.length >= 1) earned.add('standard_operator');
  if (completeSets.length >= MIN_COMPLETE_UNIFORMS) earned.add('tactical_chameleon');
  if (loadouts.some((l) => l.type_uniform === UNIFORM_PMC && CORE_LOADOUT_KEYS.every((key) => (PMC_EXCEPTIONS.includes(key) ? true : l[key] === true)))) {
    earned.add('pmc_expert');
  }

  // 4. financeiro, logística, manutenção e cronogramas
  const payments = ctx.payments || [];
  if (payments.length > 0 && !payments.some((p) => p.status === 'pending' && new Date(p.due_date) < now)) earned.add('active_standing');
  if (payments.some((p) => p.category === 'goal' && p.status === 'paid')) earned.add('generous_contributor');
  if (payments.some((p) => p.status === 'paid' && p.due_date && new Date(p.$updatedAt) <= new Date(p.due_date))) earned.add('punctual_operator');

  const vehicles = ctx.vehicles || [];
  if (vehicles.length > 0) {
    earned.add('mobile_unit');
    const carpools = ctx.carpools || [];
    if (carpools.length > 0) earned.add('logistics_specialist');
    if (carpools.length >= 5) earned.add('road_captain');
  }

  const guests = ctx.guests || [];
  if (guests.length > 0) earned.add('hospitality_host');
  if (guests.length >= 3) earned.add('team_ambassador');

  const done = (ctx.maintenances || []).filter((m) => m.status === 'completed');
  if (done.length >= 10) earned.add('bench_master');
  if (done.length >= 25) earned.add('combat_engineer');
  if (done.some((m) => Array.isArray(m.type) && m.type.includes('upgrade'))) earned.add('upgrade_expert');
  if (done.some((m) => m.technical_report && m.technical_report.length > 100)) earned.add('detailed_tech');

  const completed = (ctx.schedules || []).filter((s) => s.status === 'completed');
  const attended = completed.filter((s) => (s.attended || []).includes(operator.$id));
  if (attended.length >= 20) earned.add('mission_veteran');
  const led = completed.filter((s) => (s.leader?.$id ?? s.leader) === operator.$id);
  if (led.filter((s) => s.report && s.report.length > 50).length >= 5) earned.add('mission_reporter_silver');
  if (attended.filter((s) => localMonth(s.date) === localMonth(now)).length >= 4) earned.add('mission_perfect_attendance');
  if (led.filter((s) => (s.operators || []).length > 0 && (s.attended || []).length / s.operators.length >= 0.8).length >= 3) earned.add('mission_leader_gold');

  // 5. pessoal, saúde e legado
  if (operator.is_donor) earned.add('blood_donor');
  if (operator.health_plan) earned.add('health_protected');
  if (operator.number_fdba) earned.add('federated_operator');
  if (operator.allergies?.length || operator.medication_details?.length) earned.add('safety_first');
  if (operator.instagram) earned.add('social_media_elite');
  if (operator.media_consent) earned.add('camera_ready');
  if ((progress.prestige || 0) > 0) earned.add('prestige_master');
  if (operator.birth_date && localDay(operator.birth_date) === localDay(now)) earned.add('birthday_warrior');
  if (operator.$createdAt && new Date(operator.$createdAt) < new Date('2025-07-01')) earned.add('pioneer_member');
  if (operator.terms_accepted) earned.add('terms_compliant');
  if (operator.quote) earned.add('profile_storyteller');
  if (operator.experience === 3) earned.add('seasoned_veteran');
  if (operator.emergency_contact) earned.add('emergency_ready');
  if (operator.availability === 'both') earned.add('weekend_warrior');
  if (operator.profession) earned.add('specialized_professional');
  if (operator.blood_type && operator.emergency_contact) earned.add('blood_type_ready');
  if (level >= 10 && operator.rating === 5 && operator.name && operator.blood_type && operator.emergency_contact) earned.add('iron_operator');

  // 6. escola (semestre atual): só módulo aprovado
  const badges = schoolBadgeSlugs(now);
  const approved = SCHOOL_CATEGORIES.filter((category) => summarizeCategory(ctx.schoolAnswers || [], category).approved);
  for (const category of approved) earned.add(badges[category]);
  if (approved.length === SCHOOL_CATEGORIES.length) earned.add(badges.master);

  return [...earned];
}
