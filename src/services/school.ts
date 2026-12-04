import { Query, type Models } from "appwrite";
import { tables, DATABASE_ID, listAllRows } from "@/services/appwrite";
import dayjs from "dayjs";
import type { IOperator } from "./operator";
import { callGeneral } from "@/services/general";

export const TABLE_SCHOOL_QUESTIONS = "school_questions";
export const TABLE_SCHOOL_ANSWERS = "school_answers";

/** Regras da escola: aprovação com 70% e duas chances por prova em cada semestre. */
export const SCHOOL_PASSING_PERCENTAGE = 70;
export const SCHOOL_MAX_ATTEMPTS = 2;

export type SchoolCategory = 'rescom' | 'fta' | 'sar';
export const SCHOOL_CATEGORIES = ['fta', 'sar', 'rescom'] as SchoolCategory[];

export interface ISchoolQuestion extends Models.Row {
  text: string;
  options: string[];
  /** Só provas antigas ainda trazem o gabarito aqui; as novas são corrigidas no servidor (função General). */
  correct_option?: string;
  type: string;
  category: SchoolCategory;
  difficulty: string;
}

export interface ISchoolAnswer<To = string | IOperator, Tq = string | ISchoolQuestion> extends Models.Row {
  category: SchoolCategory;
  answers: string[];
  attempt_number: number;
  operator: To;
  questions: Tq[];
  completed_at: string | Date | null;
  score?: number;
  percentage?: number;
  correct?: number;
  /** Gravados pela função General ao corrigir a prova. */
  passed?: boolean;
  /** Resposta certa de cada questão, na ordem de `answers` (para a revisão da prova). */
  keys?: string[];
  /** Ids das questões na ordem da prova (a relação `questions` não garante ordem). */
  question_ids?: string[];
  semester?: string;
  exam?: string;
}

export interface ISchoolExamQuestion {
  $id: string;
  text: string;
  options: string[];
  category: SchoolCategory;
  difficulty: string;
  type: string;
}

export interface ISchoolExam {
  examId: string;
  mode: 'category' | 'recovery';
  categories: SchoolCategory[];
  questions: ISchoolExamQuestion[];
}

export interface ISchoolExamResult {
  category: SchoolCategory;
  answers: string[];
  keys: string[];
  correct: number;
  total: number;
  score: number;
  percentage: number;
  passed: boolean;
  attempt: number;
}

export interface ISchoolExamSubmission {
  mode: 'category' | 'recovery';
  semester: string;
  approved: boolean;
  xp: number;
  results: ISchoolExamResult[];
}

export interface IReadinessLevel {
  color: 'success' | 'danger' | 'warning' | 'info' | 'secondary';
  message: string;
  force?: boolean;
}

export interface ISemester {
  start: dayjs.Dayjs;
  end: dayjs.Dayjs;
  deadline: dayjs.Dayjs;
  label: string;
  semester: number;
  daysRemaining: number;
  isRecoveryPeriod: boolean;
}

export const SchoolService = {
  getSemesterInfo(targetDate?: string | Date | dayjs.Dayjs | null): ISemester {
    const now = targetDate ? dayjs(targetDate) : dayjs();
    const month = now.month(); // 0-indexed: 0 = Jan, 6 = Jul, 7 = Aug

    const isRecoveryPeriod = (month === 0 || month === 6);

    const semester = isRecoveryPeriod
      ? (month === 0 ? 2 : 1)
      : (month >= 6 ? 2 : 1);

    const year = (isRecoveryPeriod && month === 0)
      ? now.year() - 1
      : now.year();

    // Semester 1 regular period starts Feb 1st; Semester 2 regular period starts Aug 1st
    const start = semester === 1 ? dayjs(`${year}-02-01`) : dayjs(`${year}-08-01`);
    const end = semester === 1 ? dayjs(`${year}-06-30`) : dayjs(`${year}-12-31`);
    const deadline = end.subtract(5, 'day');

    return {
      start,
      end,
      deadline,
      label: `${year}.${semester}`,
      semester,
      isRecoveryPeriod,
      daysRemaining: deadline.diff(now, 'day')
    };
  },
  getIReadinessLevel(daysRemaining: number, hasCompletedAll: boolean, isRecoveryPeriod: boolean): IReadinessLevel {
    if (hasCompletedAll) return { color: 'success', message: 'Certificações em Dia' };

    if (isRecoveryPeriod) {
      return {
        color: 'danger',
        message: 'MODO RECUPERAÇÃO: Prazo encerrado. Regularize para liberar o sistema!',
        force: true
      };
    }

    if (daysRemaining < 0) {
      return {
        color: 'danger',
        message: 'ACESSO BLOQUEADO: Prazo de avaliação expirado.',
        force: true
      };
    }

    if (daysRemaining <= 7) return { color: 'danger', message: 'PRAZO CRÍTICO: Sistema trava em ' + (daysRemaining + 1) + ' dias!' };
    if (daysRemaining <= 15) return { color: 'warning', message: 'Atenção: Prazo de certificação terminando.' };

    return { color: 'secondary', message: 'Status Normal' };
  },
  async getAnswer(rowId: string): Promise<ISchoolAnswer> {
    const answer = await tables.getRow<ISchoolAnswer>({
      databaseId: DATABASE_ID,
      tableId: TABLE_SCHOOL_ANSWERS,
      rowId,
      queries: [
        Query.select(["*", "questions.*"]),
      ]
    });

    const order = answer.question_ids ?? [];
    if (order.length && Array.isArray(answer.questions)) {
      const byId = new Map((answer.questions as ISchoolQuestion[]).map((question) => [question.$id, question]));
      answer.questions = order.map((id) => byId.get(id)).filter(Boolean) as ISchoolQuestion[];
    }

    return this.organizeAnswers(answer);
  },
  async getAnswers(operatorId: string, categories: SchoolCategory[]): Promise<{ latest: ISchoolAnswer[], all: ISchoolAnswer[] }> {
    const { start, end } = SchoolService.getSemesterInfo();

    const allResponse = await listAllRows<ISchoolAnswer>({
      databaseId: DATABASE_ID,
      tableId: TABLE_SCHOOL_ANSWERS,
      queries: [
        Query.equal("operator", operatorId),
        Query.equal("category", categories),
        Query.orderDesc("completed_at"),
        Query.limit(1000)
      ]
    });

    const all = allResponse.rows.map(row => this.organizeAnswers(row));

    const currentSemesterAnswers = all.filter(item => {
      if (!item.completed_at) return false;
      const date = dayjs(item.completed_at);
      return (date.isAfter(start.startOf('day')) || date.isSame(start.startOf('day'))) &&
        (date.isBefore(end.endOf('day')) || date.isSame(end.endOf('day')));
    });

    const ascendingCurrent = [...currentSemesterAnswers].reverse();

    return {
      latest: this.getLastAnswers(ascendingCurrent),
      all
    };
  },
  getLastAnswers(answers: ISchoolAnswer[]): ISchoolAnswer[] {
    const latestMap = new Map<SchoolCategory, ISchoolAnswer>();

    for (const row of answers) {
      const aligned = this.organizeAnswers(row) as ISchoolAnswer;
      latestMap.set(aligned.category, aligned);
    }

    return Array.from(latestMap.values());
  },
  /** Abre uma prova no servidor: devolve as questões sorteadas SEM o gabarito. Recusa quem já foi aprovado ou esgotou as tentativas. */
  startExam(input: { mode: 'category'; category: SchoolCategory } | { mode: 'recovery' }): Promise<ISchoolExam> {
    return callGeneral<ISchoolExam>('school.start', input);
  },
  /** Envia as respostas ({ idDaQuestão: opção }); o servidor corrige, grava a prova e dá o XP. */
  submitExam(examId: string, answers: Record<string, string>): Promise<ISchoolExamSubmission> {
    return callGeneral<ISchoolExamSubmission>('school.submit', { examId, answers });
  },
  getApprovedCategories(answers: ISchoolAnswer[], targetDate?: string | Date | dayjs.Dayjs | null): SchoolCategory[] {
    const { start, end } = this.getSemesterInfo(targetDate);
    const approved = new Set<SchoolCategory>();

    for (const raw of answers) {
      if (!raw.completed_at) continue;
      const date = dayjs(raw.completed_at);
      const inSemester = (date.isAfter(start.startOf('day')) || date.isSame(start.startOf('day'))) &&
        (date.isBefore(end.endOf('day')) || date.isSame(end.endOf('day')));
      if (!inSemester) continue;

      const organized = this.organizeAnswers(raw);
      const isPassed = raw.passed === true || (organized.percentage ?? 0) >= SCHOOL_PASSING_PERCENTAGE || (organized.score ?? 0) >= SCHOOL_PASSING_PERCENTAGE / 10;
      if (isPassed) {
        approved.add(organized.category);
      }
    }

    return Array.from(approved);
  },
  /** Respostas concluídas dentro do semestre (ou do semestre da data informada). */
  filterSemester(answers: ISchoolAnswer[], targetDate?: string | Date | dayjs.Dayjs | null): ISchoolAnswer[] {
    const { start, end } = this.getSemesterInfo(targetDate);
    return answers.filter((item) => {
      if (!item.completed_at) return false;
      const date = dayjs(item.completed_at);
      return !date.isBefore(start.startOf('day')) && !date.isAfter(end.endOf('day'));
    });
  },
  /**
   * Situação de uma categoria no semestre: aprovada se QUALQUER tentativa passou (mesma regra do bloqueio do
   * sistema); só pode refazer se não aprovou e ainda tem tentativas.
   */
  summarizeCategory(answers: ISchoolAnswer[], category: SchoolCategory) {
    const mine = answers
      .filter((a) => a.category === category && a.completed_at)
      .map((a) => this.organizeAnswers(a));
    const attempts = mine.reduce((max, a) => Math.max(max, a.attempt_number || 0), 0);
    const passed = mine.find((a) => a.passed === true || (a.percentage ?? 0) >= SCHOOL_PASSING_PERCENTAGE);
    const latest = [...mine].sort((a, b) => dayjs(b.completed_at).valueOf() - dayjs(a.completed_at).valueOf())[0];

    return {
      attempts,
      approved: !!passed,
      best: passed ?? latest,
      canRetry: !passed && attempts < SCHOOL_MAX_ATTEMPTS,
    };
  },
  getMissingCertificationsFromAnswers(answers: ISchoolAnswer[], targetDate?: string | Date | dayjs.Dayjs | null): SchoolCategory[] {
    const approved = this.getApprovedCategories(answers, targetDate);
    return SCHOOL_CATEGORIES.filter(cat => !approved.includes(cat));
  },
  async listCurrentSemesterAnswers(operatorId: string): Promise<ISchoolAnswer[]> {
    try {
      const { start, end } = this.getSemesterInfo();

      const response = await tables.listRows<ISchoolAnswer>({
        databaseId: DATABASE_ID,
        tableId: TABLE_SCHOOL_ANSWERS,
        queries: [
          Query.equal("operator", operatorId),
          Query.greaterThanEqual("completed_at", start.startOf('day').toISOString()),
          Query.lessThanEqual("completed_at", end.endOf('day').toISOString()),
          Query.orderDesc("completed_at"),
          Query.limit(100)
        ]
      });

      return response.rows.map(row => this.organizeAnswers(row));
    } catch (error) {
      console.error("Erro ao buscar respostas do semestre atual:", error);
      return [];
    }
  },
  async getMissingCertifications(operatorId: string): Promise<SchoolCategory[]> {
    const answers = await this.listCurrentSemesterAnswers(operatorId);
    return this.getMissingCertificationsFromAnswers(answers);
  },
  organizeAnswers(data: ISchoolAnswer): ISchoolAnswer {
    const questions = (data.questions || []) as ISchoolQuestion[];
    const answers = (data.answers || []) as string[];

    if (!questions.length || !answers.length) {
      return {
        ...data,
        correct: data.correct ?? 0,
        score: data.score ?? 0,
        percentage: data.percentage ?? 0
      };
    }

    const { correct, score, percentage } = this.calculateScore(data);

    return {
      ...data,
      correct,
      score,
      percentage
    };
  },
  calculateScore(answerRow?: ISchoolAnswer): { correct: number, score: number, percentage: number } {
    if (!answerRow) return { correct: 0, score: 0, percentage: 0 };

    // 1) nota gravada pela função General (ou pela migração das provas antigas)
    if (answerRow.percentage !== undefined && answerRow.percentage !== null) {
      return {
        correct: answerRow.correct ?? 0,
        score: answerRow.score ?? Number(((answerRow.percentage / 100) * 10).toFixed(1)),
        percentage: answerRow.percentage,
      };
    }

    // 2) prova antiga ainda sem nota gravada: recalcula pelo gabarito das questões, se ele ainda estiver no banco
    const questions = (answerRow.questions || []) as ISchoolQuestion[];
    const answers = (answerRow.answers || []) as string[];
    const hasKeys = questions.length > 0 && typeof questions[0] === 'object' && questions[0] !== null && !!questions[0].correct_option;

    if (!hasKeys) return { correct: 0, score: 0, percentage: 0 };

    const correct = questions.reduce((acc, q, i) => {
      if (!q || !q.correct_option) return acc;
      const userAns = answers[i];
      const ans = (userAns && q.options?.includes(userAns) ? userAns : answers.find(a => !!a && q.options?.includes(a))) || userAns;
      return acc + (ans === q.correct_option ? 1 : 0);
    }, 0);
    const total = questions.length || 1;

    return {
      correct,
      score: Number(((correct / total) * 10).toFixed(1)),
      percentage: Math.round((correct / total) * 100),
    };
  }
};
