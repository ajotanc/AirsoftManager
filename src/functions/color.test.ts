import { describe, expect, it } from "vitest";
import { hexToHsv, hsvToHex, joinColor, splitColor } from "./color";

describe("cores", () => {
  it("vai e volta entre hex e HSV", () => {
    for (const hex of ["#f97316", "#10b981", "#000000", "#ffffff"]) {
      const { h, s, v } = hexToHsv(hex);
      expect(hsvToHex(h, s, v)).toBe(hex);
    }
  });
  it("guarda a opacidade no próprio hex", () => {
    expect(joinColor("#f97316", 0.3)).toBe("#f973164d");
    expect(splitColor("#f973164d").alpha).toBeCloseTo(0.3, 1);
    expect(splitColor("#f97316").alpha).toBe(1);
  });
});
