import { describe, expect, it } from "vitest";
import ExodoPreset from "./exodo-preset";

// Resolve "{token.500}" contra surface/extend/primitive do preset.
const tokens: any = ExodoPreset;
const resolve = (ref: string): string => {
  const hex = /^#/.test(ref) ? ref : null;
  if (hex) return hex;
  const [name, shade] = ref.replace(/[{}]/g, "").split(".") as [string, string];
  const src = tokens.semantic?.colorScheme?.light?.[name] ?? tokens.extend?.[name] ?? tokens.primitive?.[name];
  return src[shade];
};
const lum = (h: string) => {
  const c: number[] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(resolve(a)), lum(resolve(b))].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe("contraste dos tokens (WCAG AA)", () => {
  const buttons = tokens.components.button.colorScheme.light.root;
  for (const sev of ["success", "danger", "help", "warn"]) {
    for (const state of ["", "hover", "active"]) {
      const bg = buttons[sev][state ? `${state}Background` : "background"];
      const fg = buttons[sev][state ? `${state}Color` : "color"];
      it(`botão ${sev} ${state || "normal"} >= 4,5:1`, () => {
        expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  it("texto mudo (surface.500) >= 4,5:1 sobre branco", () => {
    expect(contrast("{surface.500}", "{surface.0}")).toBeGreaterThanOrEqual(4.5);
  });
  it("tag warn >= 4,5:1", () => {
    const t = tokens.components.tag.colorScheme.light.warn;
    expect(contrast(t.color, t.background)).toBeGreaterThanOrEqual(4.5);
  });
});
