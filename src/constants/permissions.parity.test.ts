import { describe, expect, it } from "vitest";
import { CAPABILITIES, CAPABILITY_GROUPS, CAPABILITY_KEYS, capabilityLabel, isValidRoleKey } from "./permissions";
// @ts-ignore: módulo JS da função (sem tipos)
import * as server from "../../functions/General/src/capabilities.js";

// O catálogo de capacidades existe no app (menu, rotas, tela de cargos) e na função (valida e vira rótulo da conta). As duas versões precisam concordar.
describe("capacidades: app × função", () => {
  it("mesmo catálogo, na mesma ordem, com os mesmos textos", () => {
    expect(CAPABILITIES.map((capability) => ({ ...capability }))).toEqual(server.CAPABILITIES);
    expect(CAPABILITY_KEYS).toEqual(server.CAPABILITY_KEYS);
  });

  it("mesmo rótulo de conta e mesma regra de chave de cargo", () => {
    for (const key of CAPABILITY_KEYS) expect(capabilityLabel(key), key).toBe(server.capabilityLabel(key));
    for (const key of ["voluntario", "lider_1", "A", "x y", "", "x".repeat(37)]) expect(isValidRoleKey(key), key).toBe(server.isValidRoleKey(key));
  });

  it("os cargos padrão só usam capacidades do catálogo do app", () => {
    for (const role of server.DEFAULT_ROLES) expect(role.capabilities.filter((key: string) => !CAPABILITY_KEYS.includes(key as never)), role.key).toEqual([]);
  });

  it("os grupos da tela cobrem todas as capacidades uma vez só", () => {
    expect(CAPABILITY_GROUPS.flatMap((group) => group.items.map((item) => item.key)).sort()).toEqual([...CAPABILITY_KEYS].sort());
  });
});
