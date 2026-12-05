import { Query, type Models } from "appwrite";
import { tables, DATABASE_ID } from "@/services/appwrite";

export const TABLE_NOTIFICATIONS = "notifications";

export interface INotification extends Models.Row {
  title: string;
  body: string;
  url: string;
  read: boolean;
}

/** Avisos do operador logado: a permissão de cada linha já limita a lista a quem a recebeu. */
export const NotificationService = {
  async list(): Promise<INotification[]> {
    const response = await tables.listRows<INotification>({
      databaseId: DATABASE_ID,
      tableId: TABLE_NOTIFICATIONS,
      queries: [Query.orderDesc("$createdAt"), Query.limit(100)],
    });
    return response.rows;
  },
  async markRead(rowId: string): Promise<void> {
    await tables.updateRow({ databaseId: DATABASE_ID, tableId: TABLE_NOTIFICATIONS, rowId, data: { read: true } });
  },
  async remove(rowId: string): Promise<void> {
    await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE_NOTIFICATIONS, rowId });
  },
};
