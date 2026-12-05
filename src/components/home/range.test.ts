import { describe, expect, it } from "vitest";
import { multiplierFor, rankFor } from "./range";

describe("firing range rules", () => {
  it("gives the rank for each score band", () => {
    expect([0, 24, 25, 59, 60].map(rankFor)).toEqual(["Recruta", "Recruta", "Operador", "Operador", "Atirador de elite"]);
  });

  it("raises the multiplier every five hits, capped at four", () => {
    expect([0, 4, 5, 10, 15, 40].map(multiplierFor)).toEqual([1, 1, 2, 3, 4, 4]);
  });
});
