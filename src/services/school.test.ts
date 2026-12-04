import { describe, expect, it } from "vitest";
import { SchoolService, SCHOOL_CATEGORIES, SCHOOL_MAX_ATTEMPTS, type ISchoolAnswer, type ISchoolQuestion } from "./school";

// Prova com 10 questões em que `correct` estão certas; as respostas certas são sempre "a".
const answer = (category: ISchoolAnswer["category"], correct: number, attempt: number, completed = "2026-11-10T12:00:00Z") => {
  const questions = Array.from({ length: 10 }, (_, i) => ({ options: ["a", "b"], correct_option: "a", $id: `${category}${i}` }) as unknown as ISchoolQuestion);
  const answers = questions.map((_, i) => (i < correct ? "a" : "b"));
  return { $id: `${category}-${attempt}`, category, answers, questions, attempt_number: attempt, completed_at: completed } as unknown as ISchoolAnswer;
};

describe("semestre da escola", () => {
  it("1º semestre: fev a jun, prazo 5 dias antes do fim", () => {
    const info = SchoolService.getSemesterInfo("2026-03-10");
    expect(info.label).toBe("2026.1");
    expect(info.deadline.format("YYYY-MM-DD")).toBe("2026-06-25");
    expect(info.isRecoveryPeriod).toBe(false);
  });

  it("julho e janeiro são recuperação do semestre que acabou", () => {
    expect(SchoolService.getSemesterInfo("2026-07-10")).toMatchObject({ label: "2026.1", isRecoveryPeriod: true });
    expect(SchoolService.getSemesterInfo("2027-01-10")).toMatchObject({ label: "2026.2", isRecoveryPeriod: true });
  });
});

describe("prontidão", () => {
  it("em dia quando aprovado em tudo", () => {
    expect(SchoolService.getIReadinessLevel(40, true, false).color).toBe("success");
  });
  it("trava depois do prazo e na recuperação", () => {
    expect(SchoolService.getIReadinessLevel(-1, false, false).force).toBe(true);
    expect(SchoolService.getIReadinessLevel(10, false, true).force).toBe(true);
  });
  it("aviso crítico nos últimos 7 dias", () => {
    expect(SchoolService.getIReadinessLevel(5, false, false).color).toBe("danger");
  });
});

describe("situação por módulo", () => {
  const now = "2026-11-10";

  it("aprovado com 70%", () => {
    const s = SchoolService.summarizeCategory([answer("fta", 7, 1)], "fta");
    expect(s).toMatchObject({ approved: true, canRetry: false, attempts: 1 });
  });

  it("reprovado pode refazer até esgotar as tentativas", () => {
    expect(SchoolService.summarizeCategory([answer("sar", 6, 1)], "sar").canRetry).toBe(true);
    const exhausted = SchoolService.summarizeCategory([answer("sar", 6, 1), answer("sar", 5, SCHOOL_MAX_ATTEMPTS)], "sar");
    expect(exhausted).toMatchObject({ approved: false, canRetry: false, attempts: SCHOOL_MAX_ATTEMPTS });
  });

  it("aprovação anterior vale mesmo se uma tentativa posterior for pior", () => {
    const s = SchoolService.summarizeCategory([answer("rescom", 9, 1, "2026-10-01T12:00:00Z"), answer("rescom", 2, 2)], "rescom");
    expect(s.approved).toBe(true);
  });

  it("falta certificação enquanto algum módulo não passou", () => {
    const answers = [answer("fta", 8, 1), answer("sar", 4, 1)];
    expect(SchoolService.getMissingCertificationsFromAnswers(answers, now)).toEqual(["sar", "rescom"]);
    expect(SCHOOL_CATEGORIES).toHaveLength(3);
  });

  it("fazer a prova e reprovar não conta como em dia", () => {
    const answers = SCHOOL_CATEGORIES.map((c) => answer(c, 3, 1));
    expect(SchoolService.getMissingCertificationsFromAnswers(answers, now)).toHaveLength(3);
  });

  it("filtra só o semestre atual", () => {
    const old = answer("fta", 9, 1, "2026-03-01T12:00:00Z");
    const current = answer("fta", 9, 1, "2026-09-01T12:00:00Z");
    expect(SchoolService.filterSemester([old, current], "2026-11-10")).toEqual([current]);
  });
});
