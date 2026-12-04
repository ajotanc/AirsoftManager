import { ID, Query, type Models } from "appwrite";
import { DATABASE_ID, listAllRows, tables } from "@/services/appwrite";
import defaults from "@/constants/mapAreas.json";

export const TABLE_MAP_AREAS = "map_areas";
/** Cores das áreas novas, já com a opacidade padrão (30%). */
export const AREA_COLORS = ["#f973164d", "#f59e0b4d", "#d946ef4d", "#ec48994d", "#ef44444d", "#10b9814d", "#06b6d44d"];

export interface IAreaLabel {
  text: string;
  /** Posição dentro da área; sem ela, o rótulo fica no centro. */
  at: [number, number] | null;
}

/** Prefixo do id provisório de uma área que ainda não foi salva. */
export const NEW_AREA = "new:";
export const isNewArea = (area: IMapArea) => area.id.startsWith(NEW_AREA);
/** Rótulo solto no mapa: uma linha sem desenho. */
export const isFreeLabel = (area: IMapArea) => area.points.length === 0;

export interface IMapArea {
  id: string;
  name: string;
  /** \`#rrggbbaa\`: a opacidade do preenchimento vem no próprio código. */
  color: string;
  points: [number, number][];
  labels: IAreaLabel[];
  /** Ordem de desenho: quem está por cima tem o número maior. */
  z: number;
}

type MapAreaRow = Models.Row & { name: string; color: string; points: string; labels: string | null; z: number | null };

const fromRow = (row: MapAreaRow): IMapArea => ({
  id: row.$id,
  name: row.name,
  color: row.color,
  points: JSON.parse(row.points),
  labels: row.labels ? JSON.parse(row.labels) : [],
  z: row.z ?? 0,
});

export const MapAreaService = {
  async list(): Promise<IMapArea[]> {
    try {
      const response = await listAllRows<MapAreaRow>({ databaseId: DATABASE_ID, tableId: TABLE_MAP_AREAS, queries: [Query.orderAsc("$createdAt")] });
      return response.rows.map(fromRow).sort((a, b) => a.z - b.z);
    } catch (error) {
      // sem a tabela (migração ainda não rodada) ou sem rede: o mapa não pode ficar sem as áreas
      console.error("Erro ao listar áreas do mapa:", error);
      return defaults as IMapArea[];
    }
  },
  async save(area: IMapArea): Promise<IMapArea> {
    const data = { name: area.name, color: area.color, points: JSON.stringify(area.points), labels: JSON.stringify(area.labels), z: area.z };
    const target = { databaseId: DATABASE_ID, tableId: TABLE_MAP_AREAS, data };
    const row = isNewArea(area)
      ? await tables.createRow<MapAreaRow>({ ...target, rowId: ID.unique() })
      : await tables.updateRow<MapAreaRow>({ ...target, rowId: area.id });
    return fromRow(row);
  },
  async remove(id: string): Promise<void> {
    await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE_MAP_AREAS, rowId: id });
  },
};
