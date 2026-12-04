import { describe, expect, it } from "vitest";
import { SchoolService, SCHOOL_CATEGORIES, SCHOOL_MAX_ATTEMPTS, SCHOOL_PASSING_PERCENTAGE, type ISchoolAnswer } from "./school";
// @ts-ignore: módulo JS da função (sem tipos)
import * as server from "../../functions/General/src/school-rules.js";

// As regras da escola existem no app (leitura) e na função (correção). Aqui as duas versões precisam concordar.
describe("regras da escola: app x função", () => {
  it("constantes iguais", () => {
    expect(server.SCHOOL_CATEGORIES).toEqual(SCHOOL_CATEGORIES);
    expect(server.SCHOOL_PASSING_PERCENTAGE).toBe(SCHOOL_PASSING_PERCENTAGE);
    expect(server.SCHOOL_MAX_ATTEMPTS).toBe(SCHOOL_MAX_ATTEMPTS);
  });

  it("mesmo semestre e mesma recuperação em datas de fronteira (meio-dia na Bahia)", () => {
    for (const date of ["2026-01-15", "2026-02-01", "2026-06-30", "2026-07-15", "2026-08-01", "2026-12-31", "2027-01-02"]) {
      const client = SchoolService.getSemesterInfo(`${date}T12:00:00-03:00`);
      const remote = server.getSemesterInfo(`${date}T12:00:00-03:00`);
      expect(remote.label, date).toBe(client.label);
      expect(remote.isRecoveryPeriod, date).toBe(client.isRecoveryPeriod);
    }
  });

  it("mesma situação por módulo", () => {
    const rows = [
      { category: "fta", attempt_number: 1, percentage: 40, completed_at: "2026-09-01T12:00:00Z" },
      { category: "fta", attempt_number: 2, percentage: 80, completed_at: "2026-09-02T12:00:00Z" },
      { category: "sar", attempt_number: 2, percentage: 30, completed_at: "2026-09-02T12:00:00Z" },
    ] as unknown as ISchoolAnswer[];

    for (const category of SCHOOL_CATEGORIES) {
      const client = SchoolService.summarizeCategory(rows, category);
      const remote = server.summarizeCategory(rows, category);
      expect({ attempts: remote.attempts, approved: remote.approved, canRetry: remote.canRetry }, category).toEqual({
        attempts: client.attempts, approved: client.approved, canRetry: client.canRetry,
      });
    }
  });
});
