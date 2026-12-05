// Escola tática no servidor: sorteia as questões SEM o gabarito e corrige a prova, para o app não ter como fraudar.
// Fluxo: school.start (devolve as questões e abre uma prova) -> school.submit (corrige, grava e dá o XP).
import { grantXp, syncBadges } from '../../shared/progress.js';
import { hasCapability } from '../../shared/permissions.js';
import {
  EXAM_TTL_MS,
  QUESTIONS_PER_EXAM,
  SCHOOL_CATEGORIES,
  SCHOOL_MAX_ATTEMPTS,
  XP_CATEGORY_PASS,
  XP_RECOVERY_PASS,
  filterSemester,
  getSemesterInfo,
  grade,
  missingCategories,
  shuffle,
  summarizeCategory,
} from '../../shared/school-rules.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });

const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });

/** Provas do operador no semestre atual. */
const semesterAnswers = async (api, userId) => {
  const rows = await api.listAll('school_answers', equal('operator', userId));
  return filterSemester(rows);
};

const publicQuestion = ({ $id, text, options, category, difficulty, type }) => ({ $id, text, options, category, difficulty, type });

export async function start({ api, userId, payload }) {
  if (!(await hasCapability(api, userId, 'school.view'))) return fail(403, 'forbidden', 'A escola não está liberada para o seu cargo.');
  const mode = payload?.mode;
  const answers = await semesterAnswers(api, userId);
  let categories;

  if (mode === 'category') {
    const category = payload.category;
    if (!SCHOOL_CATEGORIES.includes(category)) return fail(400, 'invalid_category', 'Módulo inválido.');

    const summary = summarizeCategory(answers, category);
    if (summary.approved) return fail(409, 'already_approved', 'Você já foi aprovado neste módulo no semestre.');
    if (!summary.canRetry) {
      return fail(409, 'attempts_exhausted', `Você usou as ${SCHOOL_MAX_ATTEMPTS} tentativas deste módulo; a recuperação libera o acesso.`);
    }
    categories = [category];
  } else if (mode === 'recovery') {
    categories = missingCategories(answers);
    if (categories.length === 0) return fail(409, 'nothing_pending', 'Você não tem módulos pendentes neste semestre.');
  } else {
    return fail(400, 'invalid_mode', 'Tipo de prova inválido.');
  }

  const questions = [];
  for (const category of categories) {
    const pool = await api.listAll('school_questions', equal('category', category));
    questions.push(...shuffle(pool).slice(0, QUESTIONS_PER_EXAM));
  }

  // provas abertas vencidas há mais de um dia não servem mais: apaga para a tabela não crescer sem parar
  const stale = await api.listAll('school_exams', { method: 'lessThan', attribute: 'expires_at', values: [new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()] });
  await Promise.all(stale.map((old) => api.remove('school_exams', old.$id).catch(() => {})));

  const exam = await api.create('school_exams', {
    operator: userId,
    mode,
    categories,
    questions: questions.map((question) => question.$id),
    expires_at: new Date(Date.now() + EXAM_TTL_MS).toISOString(),
    used: false,
  });

  return { status: 200, body: { ok: true, examId: exam.$id, mode, categories, questions: questions.map(publicQuestion) } };
}

export async function submit({ api, userId, payload }) {
  if (!(await hasCapability(api, userId, 'school.view'))) return fail(403, 'forbidden', 'A escola não está liberada para o seu cargo.');
  const { examId, answers } = payload ?? {};
  if (typeof examId !== 'string' || !answers || typeof answers !== 'object') return fail(400, 'invalid_payload', 'Envie o examId e as respostas.');

  let exam;
  try {
    exam = await api.get('school_exams', examId);
  } catch (error) {
    if (error.status === 404) return fail(404, 'exam_not_found', 'Prova não encontrada.');
    throw error;
  }

  if (exam.operator !== userId) return fail(403, 'forbidden', 'Esta prova é de outro operador.');
  if (exam.used) return fail(409, 'exam_used', 'Esta prova já foi enviada.');
  if (new Date(exam.expires_at) < new Date()) return fail(410, 'exam_expired', 'O tempo desta prova acabou. Abra uma nova.');

  // marca como usada antes de corrigir: um segundo envio da mesma prova (para refazer sabendo o gabarito) é recusado
  await api.update('school_exams', exam.$id, { used: true });

  const questions = [];
  for (const id of exam.questions) questions.push(await api.get('school_questions', id));
  // a ordem da prova é a do sorteio
  const ordered = exam.questions.map((id) => questions.find((question) => question.$id === id));

  const keys = {};
  for (const id of exam.questions) keys[id] = (await api.get('school_answer_keys', id)).correct_option;

  const results = grade(ordered, answers, keys);
  const previous = await semesterAnswers(api, userId);
  const semester = getSemesterInfo().label;
  const completedAt = new Date().toISOString();

  const saved = [];
  for (const result of results) {
    const attempt = summarizeCategory(previous, result.category).attempts + 1;
    const row = await api.create('school_answers', {
      category: result.category,
      answers: result.answers,
      attempt_number: attempt,
      operator: userId,
      questions: result.questionIds,
      question_ids: result.questionIds,
      completed_at: completedAt,
      correct: result.correct,
      score: result.score,
      percentage: result.percentage,
      passed: result.passed,
      keys: result.keys,
      semester,
      exam: exam.$id,
    });
    saved.push({ ...result, attempt, answerId: row.$id });
  }

  // XP: aprovação no módulo (+250) ou regularização completa na recuperação (+300)
  const approved = results.every((result) => result.passed);
  const xp = exam.mode === 'category' ? (results[0]?.passed ? XP_CATEGORY_PASS : 0) : approved ? XP_RECOVERY_PASS : 0;
  if (xp > 0) await grantXp(api, userId, xp);
  // aprovado (ou não), as provas do semestre mudam as insígnias da escola
  const { newBadges } = await syncBadges(api, userId);

  return { status: 200, body: { ok: true, mode: exam.mode, semester, approved, xp, newBadges, results: saved } };
}
