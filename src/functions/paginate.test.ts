import { describe, expect, it } from "vitest";
import { paginate } from "./paginate";

const source = (count: number) => async (offset: number) => ({
  rows: Array.from({ length: Math.max(0, Math.min(100, count - offset)) }, (_, i) => offset + i),
  total: count,
});

describe("paginate", () => {
  it("junta todas as páginas, passando de 1000 linhas", async () => {
    const { rows, total } = await paginate(source(2350));
    expect(rows).toHaveLength(2350);
    expect(total).toBe(2350);
    expect(rows[2349]).toBe(2349);
  });

  it("lista vazia e lista de uma página só pedem uma vez", async () => {
    let calls = 0;
    const counting = async (offset: number) => { calls++; return source(40)(offset); };
    expect((await paginate(counting)).rows).toHaveLength(40);
    expect(calls).toBe(1);
    expect((await paginate(source(0))).rows).toEqual([]);
  });

  it("página cheia no final pede mais uma e termina vazia", async () => {
    expect((await paginate(source(200))).rows).toHaveLength(200);
  });
});
