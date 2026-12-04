import { describe, expect, it } from "vitest";
import { esc } from "./html";

describe("esc", () => {
  it("neutraliza HTML e aspas do título de um evento", () => {
    expect(esc('Jogo "tático" <script>alert(1)</script> & cia')).toBe("Jogo &#34;tático&#34; &#60;script&#62;alert(1)&#60;/script&#62; &#38; cia");
  });

  it("aceita vazio e não-texto", () => {
    expect(esc(undefined)).toBe("");
    expect(esc(null)).toBe("");
    expect(esc(42)).toBe("42");
  });
});
