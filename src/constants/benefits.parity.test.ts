import { describe, expect, it } from "vitest";
import { BENEFIT_TYPES } from "./benefits";
// @ts-expect-error módulo JS da função, sem tipos
import { BENEFIT_PERCENTS } from "../../functions/shared/benefits.js";

describe("tipos de benefício", () => {
  it("a tela oferece exatamente o que o servidor aceita", () => {
    expect(BENEFIT_TYPES.map((type) => type.value).sort()).toEqual([...BENEFIT_PERCENTS].sort());
  });
});
