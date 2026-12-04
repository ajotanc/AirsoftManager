import { callGeneral } from "@/services/general";
import { createOwned } from "@/services/owned";
import { DATABASE_ID, listAllRows } from "@/services/appwrite";
import { ID, Query, type Models } from "appwrite";
import type { IOperator } from "./operator";
import type { ICarpool } from "./carpool";
import type { IVehicle } from "./vehicle";

export const TABLE_CARPOOL_REQUESTS = "carpool_requests";

export interface ICarpoolRequest<
  Op = string | IOperator,
  Cp = string | ICarpool
> extends Models.Row {
  carpool: Cp;
  requester: Op;
  status: 'pending' | 'accepted' | 'rejected';
}

export const CarpoolRequestService = {
  async create(carpool: string, requester: string): Promise<ICarpoolRequest> {
    return await createOwned<ICarpoolRequest>(TABLE_CARPOOL_REQUESTS, ID.unique(), {
        carpool,
        requester,
        status: 'pending'
      });
  },
  async listByCarpools(carpoolIds: string[]): Promise<ICarpoolRequest<IOperator, ICarpool<IVehicle>>[]> {
    const response = await listAllRows<ICarpoolRequest<IOperator, ICarpool<IVehicle>>>({
      databaseId: DATABASE_ID,
      tableId: TABLE_CARPOOL_REQUESTS,
      queries: [Query.limit(1000), 
        Query.equal("carpool", carpoolIds),
        Query.select(["*", "requester.*", "carpool.*", "carpool.vehicle.*"])
      ],
    });

    return response.rows;
  },
  /** O motorista aceita ou recusa no servidor (o pedido é de quem pediu, então o motorista não tem permissão na linha). */
  async updateStatus(rowId: string, status: 'accepted' | 'rejected'): Promise<ICarpoolRequest<IOperator, ICarpool<IVehicle>>> {
    return (await callGeneral<{ request: ICarpoolRequest<IOperator, ICarpool<IVehicle>> }>("carpool.respond", { requestId: rowId, status })).request;
  }
};
