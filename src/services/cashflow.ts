import { ID, Query, type Models } from "appwrite";
import { tables, DATABASE_ID, listAllRows } from "@/services/appwrite";
import { deleteFile, uploadFile } from "@/functions/utils";
import dayjs from "dayjs";
import type { IPayment } from "./payment";

export const TABLE_CASHFLOW = "cashflow";

export interface ICashflow<Tp = IPayment | string> extends Models.Row {
  description: string;
  amount: number;
  type: "income" | "expense";
  category: string;
  date: Date | string | null;
  reference: string;
  receipt_url: string | null;
  payment?: Tp;
  file?: File | null;
}

export const CashflowService = {
  async list(): Promise<ICashflow[]> {
    try {
      const reference = dayjs().format("YYYY");

      const response = await listAllRows<ICashflow>({
        databaseId: DATABASE_ID,
        tableId: TABLE_CASHFLOW,
        queries: [
          Query.select(["*", "payment.*", "payment.operator.*"]),
          Query.orderDesc("date"),
          Query.orderDesc("reference"),
          Query.endsWith("reference", reference),
          Query.limit(1000),
        ],
      });

      return response.rows;
    } catch (error) {
      console.error("Erro ao listar visitantes:", error);
      return [];
    }
  },
  /** Todos os lançamentos, só com o necessário para somar o saldo disponível. Falha sobe: saldo zerado enganaria. */
  async listTotals(): Promise<ICashflow[]> {
    const response = await listAllRows<ICashflow>({
      databaseId: DATABASE_ID,
      tableId: TABLE_CASHFLOW,
      queries: [Query.select(["type", "amount", "reference"])],
    });
    return response.rows;
  },
  // Adicionando o generic <T = string | IPayment>
  async listAnnual<T = string | IPayment>(year?: string | number): Promise<ICashflow<T>[]> {
    try {
      const referenceYear = year ? year.toString() : dayjs().format("YYYY");

      const response = await listAllRows<ICashflow<T>>({
        databaseId: DATABASE_ID,
        tableId: TABLE_CASHFLOW,
        queries: [
          Query.select(["*", "payment.*", "payment.operator.*"]),
          Query.orderDesc("date"),
          Query.endsWith("reference", referenceYear),
          Query.limit(1000),
        ],
      });

      return response.rows;
    } catch (error) {
      console.error("Erro ao listar financeiro:", error);
      return [];
    }
  },
  async create(data: ICashflow): Promise<ICashflow> {
    return await tables.createRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_CASHFLOW,
      rowId: ID.unique(),
      data,
    });
  },
  async upsert(
    rowId: string | undefined,
    data: Partial<ICashflow>,
    file?: File,
  ): Promise<ICashflow> {
    try {
      const isUpdate = !!rowId;
      const id = rowId || ID.unique();

      if (file instanceof File) {
        if (isUpdate && data.receipt_url) {
          await deleteFile(id, "receipt");
        }

        data.receipt_url = await uploadFile(id, file, "receipt");
      }

      const date = dayjs(data.date);
      const reference = date.format("MM/YYYY");

      return await tables.upsertRow({
        databaseId: DATABASE_ID,
        tableId: TABLE_CASHFLOW,
        rowId: id,
        data: {
          ...data,
          reference,
        },
      });
    } catch (error) {
      console.error("Erro no upsert:", error);
      throw error;
    }
  },
  async delete(cashflow: ICashflow): Promise<{}> {
    if (cashflow.receipt_url) {
      await deleteFile(cashflow.$id, "receipt");
    }

    return await tables.deleteRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_CASHFLOW,
      rowId: cashflow.$id,
    });
  },
};
