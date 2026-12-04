import { describe, expect, it } from 'vitest';
import { computeBadges, schoolBadgeSlugs, xpForEventTypes, CORE_LOADOUT_KEYS } from './badges-rules.js';

const NOW = new Date('2026-11-10T15:00:00Z');
const base = (over = {}) => ({
  operator: { $id: 'op1', rating: 0, category: 0, level: 1, arsenal: [], loadout: [], ...over.operator },
  progress: { level: 1, prestige: 0, badges: [], ...over.progress },
  ratings: [], payments: [], vehicles: [], carpools: [], guests: [], maintenances: [], schedules: [], schoolAnswers: [],
  ...Object.fromEntries(Object.entries(over).filter(([k]) => !['operator', 'progress'].includes(k))),
});
const has = (ctx) => new Set(computeBadges(ctx, NOW));

describe('XP por tipo de evento', () => {
  it('soma os tipos e usa jogo como padrão', () => {
    expect(xpForEventTypes([1])).toBe(100);
    expect(xpForEventTypes([1, 4])).toBe(500);
    expect(xpForEventTypes([])).toBe(100);
    expect(xpForEventTypes([6])).toBe(100);
  });
});

describe('patente, especialidade e perfil', () => {
  it('patente pelo nível e especialidade pela categoria', () => {
    const badges = has(base({ operator: { category: 3 }, progress: { level: 7 } }));
    expect(badges.has('rank_operador_de_linha')).toBe(true);
    expect(badges.has('specialty_sniper')).toBe(true);
  });

  it('perfil: saúde, contato e termos', () => {
    const badges = has(base({ operator: { blood_type: 'O+', emergency_contact: 'Ana', terms_accepted: true, availability: 'both', instagram: 'x' } }));
    for (const slug of ['blood_type_ready', 'emergency_ready', 'terms_compliant', 'weekend_warrior', 'social_media_elite']) expect(badges.has(slug), slug).toBe(true);
    expect(has(base()).has('terms_compliant')).toBe(false);
  });

  it('insígnia já ganha não se perde', () => {
    expect(has(base({ progress: { badges: ['pioneer_member', 'qualquer_coisa'] } })).has('qualquer_coisa')).toBe(true);
  });
});

describe('arsenal e loadout', () => {
  it('colecionador (5 armas), potência e sniper', () => {
    const arsenal = Array.from({ length: 5 }, (_, i) => ({ fps: i === 0 ? 420 : 350, category: i === 1 ? 3 : 1 }));
    const badges = has(base({ operator: { arsenal } }));
    expect(badges.has('arsenal_collector')).toBe(true);
    expect(badges.has('high_power_unit')).toBe(true);
    expect(badges.has('certified_sniper')).toBe(true);
  });

  it('loadout completo vale o uniforme padrão; 3 completos, camaleão', () => {
    const full = Object.fromEntries(CORE_LOADOUT_KEYS.map((key) => [key, true]));
    expect(has(base({ operator: { loadout: [full] } })).has('standard_operator')).toBe(true);
    expect(has(base({ operator: { loadout: [full, full, full] } })).has('tactical_chameleon')).toBe(true);
    expect(has(base({ operator: { loadout: [{ ...full, helmet: false }] } })).has('standard_operator')).toBe(false);
  });
});

describe('maestria de habilidade (média dos votos)', () => {
  const votes = (n, value) => Array.from({ length: n }, () => ({ attributes: JSON.stringify({ honor: value }) }));

  it('6 votos com nota 5 dão a maestria', () => {
    expect(has(base({ ratings: votes(6, 5) })).has('master_honor')).toBe(true);
  });

  it('poucos votos pesam menos: 1 voto 5 não basta', () => {
    expect(has(base({ ratings: votes(1, 5) })).has('master_honor')).toBe(false);
  });

  it('média baixa não dá maestria, mesmo com muitos votos (antes a SOMA enganava)', () => {
    expect(has(base({ ratings: votes(10, 3) })).has('master_honor')).toBe(false);
  });
});

describe('cronogramas (todos, não só o mês)', () => {
  it('20 presenças em missões concluídas dão veterano', () => {
    const schedules = Array.from({ length: 20 }, (_, i) => ({ $id: `s${i}`, status: 'completed', attended: ['op1'], date: '2026-01-10T12:00:00Z' }));
    expect(has(base({ schedules })).has('mission_veteran')).toBe(true);
  });

  it('liderança de ouro: 3 missões com 80% de presença', () => {
    const schedules = Array.from({ length: 3 }, (_, i) => ({ $id: `l${i}`, status: 'completed', leader: { $id: 'op1' }, operators: [1, 2, 3, 4, 5], attended: [1, 2, 3, 4], date: '2026-03-01T12:00:00Z' }));
    expect(has(base({ schedules })).has('mission_leader_gold')).toBe(true);
  });
});

describe('escola: só módulo aprovado', () => {
  const answer = (category, percentage) => ({ category, attempt_number: 1, percentage, completed_at: '2026-09-01T12:00:00Z' });
  const slugs = schoolBadgeSlugs(NOW);

  it('reprovado não ganha insígnia', () => {
    expect(has(base({ schoolAnswers: [answer('fta', 50)] })).has(slugs.fta)).toBe(false);
  });

  it('aprovado ganha a do módulo; os três, a de mestre do ano', () => {
    expect(has(base({ schoolAnswers: [answer('fta', 80)] })).has(slugs.fta)).toBe(true);
    const all = has(base({ schoolAnswers: [answer('fta', 80), answer('sar', 90), answer('rescom', 70)] }));
    expect(all.has(slugs.master)).toBe(true);
    expect(slugs).toMatchObject({ fta: 'school_certified_fta_2026_2', master: 'school_tactical_master_2026' });
  });
});

describe('financeiro', () => {
  it('em dia, pontual e contribuinte', () => {
    const payments = [{ status: 'paid', category: 'goal', due_date: '2026-11-20T12:00:00Z', $updatedAt: '2026-11-10T12:00:00Z' }];
    const badges = has(base({ payments }));
    for (const slug of ['active_standing', 'generous_contributor', 'punctual_operator']) expect(badges.has(slug), slug).toBe(true);
  });

  it('cobrança vencida pendente tira o "em dia"', () => {
    expect(has(base({ payments: [{ status: 'pending', due_date: '2026-10-01T12:00:00Z' }] })).has('active_standing')).toBe(false);
  });
});
