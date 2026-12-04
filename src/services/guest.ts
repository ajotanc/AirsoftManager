import { Query, type Models } from "appwrite";
import { callGeneral } from "@/services/general";
import { tables, DATABASE_ID, listAllRows } from "@/services/appwrite";
import type { IOperator } from "./operator";

export const TABLE_GUESTS = "visitors";

export interface IGuest<TOp = string | IOperator> extends Models.Row {
  name: string;
  codename: string;
  team: string;
  operator: TOp;
  phone: string;
  status?: boolean;
  selected?: IOperator;
}

export const TABLE_GUEST_PRIVATE = "visitor_private";

/** O telefone do convidado fica em visitor_private (só quem convidou, admin e administrativo leem): junta no que o usuário pode ver. */
const withPhones = async <T extends IGuest<unknown>>(guests: T[]): Promise<T[]> => {
  try {
    const rows = await listAllRows<Models.Row & { phone?: string }>({ databaseId: DATABASE_ID, tableId: TABLE_GUEST_PRIVATE, queries: [Query.limit(1000)] });
    const phones = new Map(rows.rows.map((row) => [row.$id, row.phone]));
    return guests.map((guest) => ({ ...guest, phone: phones.get(guest.$id) ?? "" }));
  } catch {
    return guests;
  }
};

export const GuestService = {
  async row(rowId: string): Promise<IGuest> {
    try {
      const guest = await tables.getRow<IGuest>({
        databaseId: DATABASE_ID,
        tableId: TABLE_GUESTS,
        rowId,
      });
      return (await withPhones([guest]))[0]!;
    } catch (error) {
      console.error("Erro ao buscar arsenal:", error);
      return {} as IGuest;
    }
  },
  async list(): Promise<IGuest<IOperator>[]> {
    try {
      const response = await listAllRows<IGuest<IOperator>>({
        databaseId: DATABASE_ID,
        tableId: TABLE_GUESTS,
        queries: [Query.limit(1000), Query.orderAsc("name"), Query.select(["*", "operator.*"])],
      });

      return await withPhones(response.rows);
    } catch (error) {
      console.error("Erro ao listar visitantes:", error);
      return [];
    }
  },
  async listByOperator(operatorId: string): Promise<IGuest<IOperator>[]> {
    try {
      const response = await listAllRows<IGuest<IOperator>>({
        databaseId: DATABASE_ID,
        tableId: TABLE_GUESTS,
        queries: [Query.limit(1000), Query.equal("operator", operatorId)],
      });

      return await withPhones(response.rows);
    } catch (error) {
      console.error("Erro ao listar visitantes:", error);
      return [];
    }
  },
  /** Cria ou altera o convidado no servidor (o telefone vai para a tabela privada). */
  async create(data: IGuest): Promise<IGuest> {
    return (await callGeneral<{ guest: IGuest }>("guest.save", { data: { ...data, status: true } })).guest;
  },
  async upsert(rowId: string | undefined, data: Partial<IGuest>): Promise<IGuest> {
    return (await callGeneral<{ guest: IGuest }>("guest.save", { guestId: rowId, data })).guest;
  },
  async delete(rowId: string): Promise<{}> {
    const deleted = await tables.deleteRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_GUESTS,
      rowId,
    });
    // o telefone do convidado sai junto (se não houver, o Appwrite responde 404)
    await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE_GUEST_PRIVATE, rowId }).catch(() => undefined);
    return deleted;
  },
};