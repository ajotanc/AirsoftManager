import { describe, it, expect } from "vitest";
import { availableBalance, keptShare, monthTotals } from "./cashflow";

describe("monthTotals", () => {
  it("soma só o mês pedido e trata a saída negativa como valor gasto", () => {
    const rows = [
      { type: "income", amount: 100.5, reference: "12/2026" },
      { type: "expense", amount: -30, reference: "12/2026" },
      { type: "expense", amount: 20, reference: "12/2026" },
      { type: "income", amount: 999, reference: "11/2026" },
    ];
    expect(monthTotals(rows, "12/2026")).toEqual({ income: 100.5, expense: 50 });
  });
});

describe("availableBalance", () => {
  it("acumula todos os meses e anos", () => {
    expect(availableBalance([
      { type: "income", amount: 300, reference: "11/2025" },
      { type: "expense", amount: -100, reference: "02/2026" },
      { type: "income", amount: 50, reference: "12/2026" },
    ])).toBe(250);
  });
});

describe("keptShare", () => {
  it("fica entre 0 e 1, mesmo sem entrada ou com saída maior", () => {
    expect(keptShare({ income: 200, expense: 50 })).toBe(0.75);
    expect(keptShare({ income: 0, expense: 0 })).toBe(0);
    expect(keptShare({ income: 10, expense: 30 })).toBe(0);
  });
});
