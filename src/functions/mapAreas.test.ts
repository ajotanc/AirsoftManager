import { describe, expect, it } from "vitest";
import L from "leaflet";
import { EARTH_RADIUS, clampCenter, formatArea, formatLength, isInside, polygonArea, rectsOverlap, slideOffsets, snapPoint, straightPoint } from "./mapAreas";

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

describe("metragem", () => {
  // quadrado de 0,001° no equador: lado = R · 0,001 · π/180 ≈ 111,19 m
  const side = (EARTH_RADIUS * 0.001 * Math.PI) / 180;
  const square: [number, number][] = [[0, 0], [0, 0.001], [0.001, 0.001], [0.001, 0]];

  it("mede a área em metros reais", () => {
    expect(polygonArea(square) / side ** 2).toBeCloseTo(1, 4);
    expect(polygonArea([...square].reverse())).toBeCloseTo(polygonArea(square), 6);
  });

  it("formata em pt-BR", () => {
    expect(formatLength(12.54)).toBe("12,5 m");
    expect(formatArea(1250.4)).toBe("1.250 m²");
  });
});

describe("sobreposição dos rótulos", () => {
  it("acusa caixas que se cobrem ou quase encostam", () => {
    const box = { left: 0, right: 10, top: 0, bottom: 10 };
    expect(rectsOverlap(box, { left: 5, right: 15, top: 5, bottom: 15 })).toBe(true);
    expect(rectsOverlap(box, { left: 11, right: 20, top: 0, bottom: 10 })).toBe(true);
    expect(rectsOverlap(box, { left: 13, right: 20, top: 0, bottom: 10 })).toBe(false);
  });

  it("desliza pela linha a partir do meio, sem chegar às pontas", () => {
    // + 0 troca o -0 por 0
    expect(slideOffsets(L.point(0, 0), L.point(100, 0)).map(([x, y]) => [x + 0, y + 0])).toEqual([[0, 0], [12, 0], [-12, 0], [24, 0], [-24, 0], [36, 0], [-36, 0]]);
    expect(slideOffsets(L.point(0, 0), L.point(10, 0))).toEqual([[0, 0]]);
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
