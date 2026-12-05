import { describe, expect, it } from "vitest";
import { SKILL_ATTRIBUTES } from "@/constants/airsoft";
// @ts-expect-error módulo JS da função, sem tipos
import { SKILL_FIELDS } from "../../functions/operators/src/access.js";

// o app e o servidor precisam concordar sobre quais habilidades existem (o servidor recusa nota com habilidade faltando)
describe("notas de habilidade: app × servidor", () => {
  it("as habilidades são as mesmas", () => {
    expect([...SKILL_FIELDS].sort()).toEqual(SKILL_ATTRIBUTES.map(({ field }) => field).sort());
  });
});
