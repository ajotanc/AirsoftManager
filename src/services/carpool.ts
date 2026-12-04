import { tables, DATABASE_ID, listAllRows } from "@/services/appwrite";
import { createOwned, upsertOwned } from "@/services/owned";
import { ID, Query, type Models } from "appwrite";
import type { IVehicle } from "./vehicle";

export const TABLE_CARPOOLS = "carpools";

export interface ICarpool<Vh = string | IVehicle> extends Models.Row {
  vehicle: Vh;
  event: string;
  available_seats: number;
  departure_point: string;
  departure_time: string;
  selected?: IVehicle;
}

export type ICarpoolDetail = ICarpool<IVehicle<string>>;

export const CarpoolService = {
  async listByEvent(eventId: string): Promise<ICarpool<IVehicle>[]> {
    try {
      const response = await listAllRows<ICarpool<IVehicle>>({
        databaseId: DATABASE_ID,
        tableId: TABLE_CARPOOLS,
        queries: [Query.limit(1000), 
          Query.equal("vehicle", eventId),
          Query.select(["*", "driver.*", "vehicle.*"]), // Hidrata motorista e veículo
        ],
      });
      return response.rows;
    } catch (error) {
      console.error("Erro ao listar caronas do evento:", error);
      return [];
    }
  },
  async listByVehicles(vehicleId: string[]): Promise<ICarpool<IVehicle>[]> {
    try {
      const response = await listAllRows<ICarpool<IVehicle>>({
        databaseId: DATABASE_ID,
        tableId: TABLE_CARPOOLS,
        queries: [Query.limit(1000), 
          Query.equal("vehicle", vehicleId)
        ],
      });
      return response.rows;
    } catch (error) {
      console.error("Erro ao listar caronas do evento:", error);
      return [];
    }
  },
  async create(data: Partial<ICarpool>): Promise<ICarpool> {
    return await createOwned(TABLE_CARPOOLS, ID.unique(), data as ICarpool);
  },
  async upsert(
    rowId: string | undefined,
    data: Partial<ICarpool>
  ): Promise<ICarpool> {
    try {
      const id = rowId || ID.unique();

      return await upsertOwned<ICarpool>(TABLE_CARPOOLS, id, data);
    } catch (error) {
      console.error("Erro no upsert:", error);
      throw error;
    }
  },
  async delete(rowId: string): Promise<{}> {
    return await tables.deleteRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_CARPOOLS,
      rowId,
    });
  },
  async updateSeats(requestId: string, available_seats: number): Promise<ICarpool> {
    return await tables.updateRow<ICarpool>({
      databaseId: DATABASE_ID,
      tableId: TABLE_CARPOOLS,
      rowId: requestId,
      data: { available_seats },
    });
  }
};