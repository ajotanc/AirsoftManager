import { describe, expect, it } from "vitest";
import { parseRegistrationDate } from "./utils";

describe("início das inscrições", () => {
  it("lê dd/mm/aaaa como dia/mês (15/08 não vira mês 15)", () => {
    const date = parseRegistrationDate("15/08/2026");
    expect(date.isValid()).toBe(true);
    expect(date.format("YYYY-MM-DD")).toBe("2026-08-15");
  });

  it("aceita ISO (variável de ambiente)", () => {
    expect(parseRegistrationDate("2026-08-15").format("DD/MM/YYYY")).toBe("15/08/2026");
  });

  it("rejeita data inexistente", () => {
    expect(parseRegistrationDate("31/02/2026").isValid()).toBe(false);
    expect(parseRegistrationDate("").isValid()).toBe(false);
  });
});
