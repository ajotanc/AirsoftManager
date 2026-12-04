import { callGeneral } from "@/services/general";
import { QrCodePix } from "qrcode-pix";
import { ID, Query, type Models } from "appwrite";
import { tables, DATABASE_ID, listAllRows } from "@/services/appwrite";
import { TEAM_NAME } from "@/constants/airsoft";
import { deleteFile, uploadFile } from "@/functions/utils";
import type { IOperator } from "./operator";
import dayjs from "dayjs";
import type { IGoal } from "./goal";
import type { ITournament } from "./tournament";

export const TABLE_PAYMENTS = "payments";
const key = import.meta.env.VITE_PIX_KEY;

export interface IPayment<To = IOperator | string> extends Models.Row {
  description: string;
  amount: number;
  status: "created" | "pending" | "overdue" | "paid";
  category: string;
  reference: string;
  receipt_url: string | null;
  goal?: string | IGoal;
  tournament?: string | ITournament;
  operator: To;
  due_date: Date | string | null;
  file?: File;
}

export const PaymentService = {
  async list(): Promise<IPayment[]> {
    const reference = dayjs().format("YYYY");

    try {
      const response = await listAllRows<IPayment>({
        databaseId: DATABASE_ID,
        tableId: TABLE_PAYMENTS,
        queries: [
          Query.select(["*", "operator.*"]),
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
  async listByOperator(operatorId: string): Promise<IPayment[]> {
    const reference = dayjs().format("YYYY");

    try {
      const response = await listAllRows<IPayment>({
        databaseId: DATABASE_ID,
        tableId: TABLE_PAYMENTS,
        queries: [
          Query.select(["*", "operator.*"]),
          Query.orderAsc("reference"),
          Query.equal("operator", operatorId),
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
  /** Cria a cobrança no servidor: o operador só cria para si e nunca já "paga"; financeiro/admin cria para qualquer um. */
  async create(data: IPayment, paymentId: string = ID.unique()): Promise<IPayment> {
    return (await callGeneral<{ payment: IPayment }>("payment.create", { paymentId, data })).payment;
  },
  async upsert(
    rowId: string | undefined,
    data: Partial<IPayment>,
  ): Promise<IPayment> {
    try {
      // cobrança nova: pela função, que dá ao operador a permissão de ler a própria cobrança
      if (!rowId) return await this.create(data as IPayment);

      return await tables.updateRow<IPayment>({ databaseId: DATABASE_ID, tableId: TABLE_PAYMENTS, rowId, data });
    } catch (error) {
      console.error("Erro no upsert:", error);
      throw error;
    }
  },
  async delete(payment: IPayment): Promise<{}> {
    if (payment.receipt_url) {
      await deleteFile(payment.$id, "payment");
    }

    return await tables.deleteRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_PAYMENTS,
      rowId: payment.$id,
    });
  },
  async generatePix(
    value: number,
    message: string,
    transactionId: string,
  ): Promise<{ payload: string; base64: string }> {
    const qrCodePix = QrCodePix({
      version: "01",
      key,
      name: TEAM_NAME,
      city: "SALVADOR",
      transactionId,
      message,
      value,
    });

    return {
      payload: qrCodePix.payload(),
      base64: await qrCodePix.base64(),
    };
  },
  async payment(rowId: string, file: File): Promise<IPayment> {
    try {
      const urlFormatted = await uploadFile(rowId, file, "payment");

      return (await callGeneral<{ payment: IPayment }>("payment.receipt", { paymentId: rowId, receiptUrl: urlFormatted })).payment;
    } catch (error) {
      console.error("Erro no upsert:", error);
      return {} as IPayment;
    }
  },
  /**
   * Confirma o pagamento no servidor (financeiro/admin): marca como pago, lança no caixa, soma à meta, dá o XP ao pagador e
   * aplica o efeito da categoria (matrícula ativa o operador). Repetir não duplica nada.
   */
  async confirmPayment(rowId: string): Promise<{ status: "paid"; xp: number }> {
    return await callGeneral<{ status: "paid"; xp: number }>("payment.settle", { paymentId: rowId });
  },
  async contribute(data: IPayment, file: File): Promise<IPayment> {
    const rowId = ID.unique();
    const urlFormatted = await uploadFile(rowId, file, "payment");

    return await this.create({ ...data, receipt_url: urlFormatted }, rowId);
  },
  async transaction(data: IPayment, file?: File): Promise<IPayment> {
    const rowId = ID.unique();

    if (file) {
      const urlFormatted = await uploadFile(rowId, file, "payment");
      data.receipt_url = urlFormatted;
    }

    const payment = await this.create(data, rowId);

    // pagamento já lançado como pago: o servidor registra no caixa e dá o XP
    if (payment.status === 'paid') {
      await this.confirmPayment(payment.$id);
    }

    return payment;
  },
};
