import L from "leaflet";
import { splitColor } from "@/functions/color";
import type { IAreaLabel, IMapArea } from "@/services/mapArea";

type Coords = [number, number];

/** Elemento do rótulo, com a cor da área. O texto entra como texto, nunca como HTML. */
export const labelElement = (text: string, color: string, className = "") => {
  const element = document.createElement("div");
  element.className = `tactical-rotated-box ${className}`.trim();
  element.style.color = element.style.borderColor = splitColor(color).hex;
  element.textContent = text;
  return element;
};

export const labelPosition = (area: IMapArea, label: IAreaLabel): L.LatLng =>
  label.at ? L.latLng(label.at) : L.latLngBounds(area.points).getCenter();

/** Desenha uma área (polígono + rótulos) no grupo. */
export const drawArea = (group: L.LayerGroup, area: IMapArea, options: L.PolylineOptions = {}, withLabels = true) => {
  const { hex, alpha } = splitColor(area.color);
  const polygon = L.polygon(area.points, { color: hex, fillColor: hex, fillOpacity: alpha, weight: 0.6, interactive: false, ...options }).addTo(group);
  // sem pontos é um rótulo solto; com 1 ou 2 o desenho ainda está começando
  if (!withLabels || (area.points.length > 0 && area.points.length < 3)) return polygon;
  for (const label of area.labels) {
    L.tooltip({ permanent: true, direction: "center", className: "tactical-zone-tooltip-bare" })
      .setContent(labelElement(label.text, area.color))
      .setLatLng(labelPosition(area, label))
      .addTo(group);
  }
  return polygon;
};

export const isInside = ([lat, lng]: Coords, ring: Coords[]): boolean =>
  ring.reduce((inside, [aLat, aLng], i) => {
    const [bLat, bLng] = ring[(i + 1) % ring.length]!;
    return (aLat > lat) !== (bLat > lat) && lng < ((bLng - aLng) * (lat - aLat)) / (bLat - aLat) + aLng ? !inside : inside;
  }, false);

/** Uma linha que atrai pontos: fechada (área) ou não. */
export type Guide = Coords[];

/**
 * Ímã: se o ponto estiver a até `tolerance` pixels de um vértice, vira o próprio vértice; senão, de uma linha, cai em cima dela.
 * Trabalha em pixels do zoom atual sem arredondar, para o ponto ficar exatamente sobre a linha.
 */
export const snapPoint = (map: Pick<L.Map, "project" | "unproject" | "getZoom">, point: Coords, guides: { vertices: Coords[]; segments: [Coords, Coords][] }, tolerance = 10): Coords => {
  const zoom = map.getZoom();
  const project = (coords: Coords) => map.project(L.latLng(coords), zoom);
  const origin = project(point);
  const nearest = <T>(items: T[], distance: (item: T) => number) =>
    items.reduce<{ item?: T; distance: number }>((best, item) => (distance(item) < best.distance ? { item, distance: distance(item) } : best), { distance: tolerance });

  const vertex = nearest(guides.vertices, (coords) => origin.distanceTo(project(coords))).item;
  if (vertex) return [vertex[0], vertex[1]];
  const segment = nearest(guides.segments, ([a, b]) => L.LineUtil.pointToSegmentDistance(origin, project(a), project(b))).item;
  if (!segment) return point;
  const { lat, lng } = map.unproject(L.LineUtil.closestPointOnSegment(origin, project(segment[0]), project(segment[1])), zoom);
  return [lat, lng];
};

/**
 * Linha reta (Shift): leva o ponto para o múltiplo de 45° mais próximo a partir da âncora, como visto na tela
 * (`bearing` é a rotação do mapa, em graus).
 */
export const straightPoint = (map: Pick<L.Map, "project" | "unproject" | "getZoom">, anchor: Coords, point: Coords, bearing = 0): Coords => {
  const zoom = map.getZoom();
  const from = map.project(L.latLng(anchor), zoom);
  const offset = map.project(L.latLng(point), zoom).subtract(from);
  const turn = (bearing * Math.PI) / 180;
  const angle = Math.round((Math.atan2(offset.y, offset.x) + turn) / (Math.PI / 4)) * (Math.PI / 4) - turn;
  const length = offset.x * Math.cos(angle) + offset.y * Math.sin(angle);
  const { lat, lng } = map.unproject(from.add(L.point(length * Math.cos(angle), length * Math.sin(angle))), zoom);
  return [lat, lng];
};

/** Mantém o centro da tela dentro da arena, para o arrasto funcionar em qualquer zoom e rotação. */
export const clampCenter = (center: L.LatLng, bounds: L.LatLngBounds): L.LatLng =>
  L.latLng(
    Math.min(Math.max(center.lat, bounds.getSouth()), bounds.getNorth()),
    Math.min(Math.max(center.lng, bounds.getWest()), bounds.getEast()),
  );
