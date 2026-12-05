import { describe, expect, it } from "vitest";
import { functionOf } from "./functions";

const mains = import.meta.glob<{ actions: Record<string, unknown> }>("../../functions/*/src/main.js", { eager: true });

describe("funções do servidor", () => {
  it("o app manda cada ação para a função que a registra", () => {
    const registered = Object.entries(mains).flatMap(([path, { actions }]) => Object.keys(actions).map((action) => [action, path.split("/").slice(-3)[0]]));
    expect(registered.length).toBeGreaterThan(20);
    for (const [action, id] of registered) expect(functionOf(action!), action).toBe(id);
  });
});
