import { tables, DATABASE_ID, listAllRows } from "@/services/appwrite";
import { upsertOwned } from "@/services/owned";
import { ID, Query, type Models } from "appwrite";
import type { IOperator } from "./operator";

export const TABLE_VEHICLES = "vehicles";

export type IVehicleType = 'car' | 'motorcycle' | 'van' | 'bus';

export interface IVehicle<Tv = string | IOperator> extends Models.Row {
  driver: Tv;
  type: IVehicleType;
  brand: string;
  model: string;
  color?: string;
  total_seats: number;
  selected?: IOperator;
}

export const VehicleService = {
  async listByOperator(operatorId: string): Promise<IVehicle[]> {
    try {
      const response = await listAllRows<IVehicle>({
        databaseId: DATABASE_ID,
        tableId: TABLE_VEHICLES,
        queries: [Query.limit(1000), Query.equal("driver", operatorId)],
      });
      return response.rows;
    } catch (error) {
      console.error("Erro ao listar veículos:", error);
      return [];
    }
  },
  async upsert(rowId: string | undefined, data: Partial<IVehicle>): Promise<IVehicle> {
    const id = rowId || ID.unique();

    return await upsertOwned(TABLE_VEHICLES, id, data);
  },
  async delete(rowId: string): Promise<{}> {
    return await tables.deleteRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_VEHICLES,
      rowId,
    });
  }
};