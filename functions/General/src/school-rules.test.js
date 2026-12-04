import { describe, expect, it } from 'vitest';
import {
  SCHOOL_CATEGORIES, applyXp, filterSemester, getSemesterInfo, grade, missingCategories, shuffle, summarizeCategory,
} from './school-rules.js';

const question = (id, category, options = ['a', 'b', 'c']) => ({ $id: id, category, options });

describe('semestre (horário da Bahia, UTC-3)', () => {
  it('1º semestre vai de 1/fev a 30/jun', () => {
    const info = getSemesterInfo('2026-03-10T12:00:00Z');
    expect(info.label).toBe('2026.1');
    expect(info.start.toISOString()).toBe('2026-02-01T03:00:00.000Z');
    expect(info.end.toISOString()).toBe('2026-07-01T02:59:59.999Z');
  });

  it('julho e janeiro são recuperação do semestre que acabou', () => {
    expect(getSemesterInfo('2026-07-10T12:00:00Z')).toMatchObject({ label: '2026.1', isRecoveryPeriod: true });
    expect(getSemesterInfo('2027-01-10T12:00:00Z')).toMatchObject({ label: '2026.2', isRecoveryPeriod: true });
  });

  it('a virada do dia usa o horário local: 31/jul 23h na Bahia ainda é julho', () => {
    expect(getSemesterInfo('2026-08-01T01:00:00Z').isRecoveryPeriod).toBe(true);
    expect(getSemesterInfo('2026-08-01T03:00:00Z').isRecoveryPeriod).toBe(false);
  });

  it('filtra as provas do semestre', () => {
    const old = { completed_at: '2026-03-01T12:00:00Z' };
    const current = { completed_at: '2026-09-01T12:00:00Z' };
    expect(filterSemester([old, current, {}], '2026-11-10T12:00:00Z')).toEqual([current]);
  });
});

describe('situação por módulo', () => {
  it('aprovado com 70% e não refaz', () => {
    expect(summarizeCategory([{ category: 'fta', attempt_number: 1, percentage: 70 }], 'fta')).toEqual({ attempts: 1, approved: true, canRetry: false });
  });

  it('reprovado refaz até duas tentativas', () => {
    expect(summarizeCategory([{ category: 'sar', attempt_number: 1, percentage: 60 }], 'sar').canRetry).toBe(true);
    expect(summarizeCategory([{ category: 'sar', attempt_number: 2, percentage: 60 }], 'sar')).toMatchObject({ approved: false, canRetry: false });
  });

  it('aprovação anterior vale mesmo com tentativa pior depois', () => {
    expect(summarizeCategory([{ category: 'rescom', attempt_number: 1, passed: true }, { category: 'rescom', attempt_number: 2, percentage: 10 }], 'rescom').approved).toBe(true);
  });

  it('lista os módulos pendentes', () => {
    expect(missingCategories([{ category: 'fta', percentage: 90 }])).toEqual(['sar', 'rescom']);
    expect(SCHOOL_CATEGORIES).toEqual(['fta', 'sar', 'rescom']);
  });
});

describe('correção da prova', () => {
  const questions = [question('q1', 'fta'), question('q2', 'fta'), question('q3', 'sar'), question('q4', 'sar')];
  const keys = { q1: 'a', q2: 'b', q3: 'c', q4: 'a' };

  it('nota por categoria', () => {
    const [fta, sar] = grade(questions, { q1: 'a', q2: 'b', q3: 'a', q4: 'b' }, keys);
    expect(fta).toMatchObject({ category: 'fta', correct: 2, total: 2, percentage: 100, score: 10, passed: true, answers: ['a', 'b'], keys: ['a', 'b'] });
    expect(sar).toMatchObject({ category: 'sar', correct: 0, percentage: 0, passed: false });
  });

  it('resposta ausente ou fora das opções erra', () => {
    const [fta] = grade([question('q1', 'fta'), question('q2', 'fta')], { q1: 'zzz' }, { q1: 'zzz', q2: 'a' });
    expect(fta.correct).toBe(0);
    expect(fta.answers).toEqual(['', '']);
  });

  it('70% passa, 60% não', () => {
    const ten = Array.from({ length: 10 }, (_, i) => question(`q${i}`, 'fta'));
    const key = Object.fromEntries(ten.map((q) => [q.$id, 'a']));
    const answer = (right) => Object.fromEntries(ten.map((q, i) => [q.$id, i < right ? 'a' : 'b']));
    expect(grade(ten, answer(7), key)[0].passed).toBe(true);
    expect(grade(ten, answer(6), key)[0].passed).toBe(false);
  });
});

describe('XP', () => {
  it('soma e calcula o nível', () => {
    expect(applyXp({ xp: 150, prestige: 0, badges: [] }, 250)).toMatchObject({ xp: 400, level: 3, prestige: 0 });
  });

  it('vira prestígio ao passar de 100 níveis', () => {
    const result = applyXp({ xp: 19900, prestige: 0, badges: ['x'] }, 250);
    expect(result).toMatchObject({ xp: 150, prestige: 1, level: 1 });
    expect(result.badges).toContain('prestige_master');
  });
});

describe('sorteio', () => {
  it('embaralha sem perder itens', () => {
    expect(shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});
