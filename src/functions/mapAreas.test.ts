import { describe, expect, it } from "vitest";
import L from "leaflet";
import { clampCenter, isInside, snapPoint, straightPoint } from "./mapAreas";

describe("clampCenter", () => {
  const bounds = L.latLngBounds([0, 0], [10, 10]);
  it("não mexe em quem está dentro e traz de volta quem saiu", () => {
    expect(clampCenter(L.latLng(5, 5), bounds)).toEqual(L.latLng(5, 5));
    expect(clampCenter(L.latLng(-3, 12), bounds)).toEqual(L.latLng(0, 10));
  });
});

describe("isInside", () => {
  it("diz se o ponto está dentro do desenho", () => {
    const square: [number, number][] = [[0, 0], [0, 10], [10, 10], [10, 0]];
    expect(isInside([5, 5], square)).toBe(true);
    expect(isInside([15, 5], square)).toBe(false);
  });
});

describe("snapPoint (ímã)", () => {
  // 1 grau = 1 pixel, para as distâncias ficarem fáceis de ler
  const map = { getZoom: () => 0, project: (p: L.LatLng) => L.point(p.lng, p.lat), unproject: (p: L.Point) => L.latLng(p.y, p.x) } as unknown as L.Map;
  const guides = { vertices: [[0, 0], [0, 100]] as [number, number][], segments: [[[0, 0], [0, 100]]] as [[number, number], [number, number]][] };

  it("com Shift a linha sai reta (múltiplos de 45° na tela, mesmo com o mapa girado)", () => {
    expect(straightPoint(map, [0, 0], [3, 40])).toEqual([0, 40]);
    const [lat, lng] = straightPoint(map, [0, 0], [38, 40]);
    expect(lat).toBeCloseTo(lng, 9);
    const turned = straightPoint(map, [0, 0], [3, 40], 90);
    expect(turned[0]).toBeCloseTo(0, 9);
  });

  it("gruda no vértice, depois na linha, e deixa livre o que está longe", () => {
    expect(snapPoint(map, [4, 3], guides)).toEqual([0, 0]);
    expect(snapPoint(map, [6, 50], guides)).toEqual([0, 50]);
    expect(snapPoint(map, [30, 50], guides)).toEqual([30, 50]);
  });
});
