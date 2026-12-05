// Regras da escola, sem dependências nem acesso a rede, para poderem ser testadas.
// A versão do app (src/services/school.ts) segue as mesmas regras; src/services/school.parity.test.ts garante que não divergem.

export const SCHOOL_CATEGORIES = ['fta', 'sar', 'rescom'];
export const SCHOOL_PASSING_PERCENTAGE = 70;
export const SCHOOL_MAX_ATTEMPTS = 2;
export const QUESTIONS_PER_EXAM = 10;
export const EXAM_TTL_MS = 2 * 60 * 60 * 1000;
export const XP_CATEGORY_PASS = 250;
export const XP_RECOVERY_PASS = 300;
export const EXPERIENCE_PER_LEVEL = 200;

// A equipe é da Bahia (UTC-3, sem horário de verão): os limites do semestre valem no horário local.
const OFFSET_MS = 3 * 60 * 60 * 1000;

const toLocal = (date) => new Date(new Date(date).getTime() - OFFSET_MS);

/** Semestre de uma data (padrão: agora). Fev-jun = 1º, ago-dez = 2º; janeiro e julho são recuperação do semestre que acabou. */
export function getSemesterInfo(target = new Date()) {
  const local = toLocal(target);
  const month = local.getUTCMonth();
  const isRecoveryPeriod = month === 0 || month === 6;
  const semester = isRecoveryPeriod ? (month === 0 ? 2 : 1) : month >= 6 ? 2 : 1;
  const year = isRecoveryPeriod && month === 0 ? local.getUTCFullYear() - 1 : local.getUTCFullYear();

  const startMonth = semester === 1 ? 1 : 7;
  const endMonth = semester === 1 ? 5 : 11;
  const endDay = semester === 1 ? 30 : 31;

  // 00:00 e 23:59:59.999 no horário local, em UTC
  const start = new Date(Date.UTC(year, startMonth, 1) + OFFSET_MS);
  const end = new Date(Date.UTC(year, endMonth, endDay, 23, 59, 59, 999) + OFFSET_MS);

  return { label: `${year}.${semester}`, semester, year, isRecoveryPeriod, start, end };
}

export function filterSemester(answers, target = new Date()) {
  const { start, end } = getSemesterInfo(target);
  return answers.filter((answer) => {
    if (!answer.completed_at) return false;
    const date = new Date(answer.completed_at);
    return date >= start && date <= end;
  });
}

/** Situação de uma categoria: aprovada se QUALQUER tentativa passou; só refaz quem não passou e ainda tem tentativas. */
export function summarizeCategory(semesterAnswers, category) {
  const mine = semesterAnswers.filter((answer) => answer.category === category);
  const attempts = mine.reduce((max, answer) => Math.max(max, answer.attempt_number || 0), 0);
  const approved = mine.some((answer) => answer.passed === true || (answer.percentage ?? 0) >= SCHOOL_PASSING_PERCENTAGE);
  return { attempts, approved, canRetry: !approved && attempts < SCHOOL_MAX_ATTEMPTS };
}

export function missingCategories(semesterAnswers) {
  return SCHOOL_CATEGORIES.filter((category) => !summarizeCategory(semesterAnswers, category).approved);
}

export function shuffle(items, random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Corrige uma prova. `questions` na ordem da prova ({ $id, category, options }), `answers` { [questionId]: opção }
 * e `keys` { [questionId]: opção certa }. Devolve uma nota por categoria; resposta ausente ou fora das opções erra.
 */
export function grade(questions, answers, keys) {
  const categories = [...new Set(questions.map((question) => question.category))];

  return categories.map((category) => {
    const list = questions.filter((question) => question.category === category);
    const given = list.map((question) => {
      const answer = answers[question.$id];
      return typeof answer === 'string' && (question.options || []).includes(answer) ? answer : '';
    });
    const correctOptions = list.map((question) => keys[question.$id] ?? '');
    const correct = given.filter((answer, index) => answer !== '' && answer === correctOptions[index]).length;
    const total = list.length;
    const percentage = total ? Math.round((correct / total) * 100) : 0;
    const score = total ? Number(((correct / total) * 10).toFixed(1)) : 0;

    return {
      category,
      questionIds: list.map((question) => question.$id),
      answers: given,
      keys: correctOptions,
      correct,
      total,
      score,
      percentage,
      passed: percentage >= SCHOOL_PASSING_PERCENTAGE,
    };
  });
}

/** XP e nível do operador depois de ganhar `amount` (mesma regra de BadgeService.addActivityXp). */
export function applyXp(operator, amount) {
  let xp = (operator.xp || 0) + amount;
  let prestige = operator.prestige || 0;
  const badges = new Set(operator.badges || []);

  while (xp >= 100 * EXPERIENCE_PER_LEVEL) {
    prestige++;
    xp -= 100 * EXPERIENCE_PER_LEVEL;
    badges.add('prestige_master');
  }

  return { xp, prestige, level: Math.min(Math.floor(xp / EXPERIENCE_PER_LEVEL) + 1, 100), badges: [...badges] };
}
