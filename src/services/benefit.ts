import { Query, type Models } from "appwrite";
import { DATABASE_ID, listAllRows } from "@/services/appwrite";
import { callAction } from "@/services/action";

export const TABLE_BENEFITS = "benefits";

/** Isenção (100%) ou desconto na mensalidade de um operador: de um mês só (`reference` = "MM/AAAA") ou recorrente (todo mês, até excluir). */
export interface IBenefit extends Models.Row {
  operator: string | { $id: string };
  percent: number;
  recurring: boolean;
  reference: string | null;
  reason?: string | null;
}

export type IBenefitDraft = Pick<IBenefit, "percent" | "recurring" | "reason"> & { operator: string; reference?: string | null };

export interface IBenefitSaveResult {
  benefit: IBenefit;
  regeneratedPayment: boolean;
}

export const BenefitService = {
  async list(): Promise<IBenefit[]> {
    try {
      const response = await listAllRows<IBenefit>({
        databaseId: DATABASE_ID,
        tableId: TABLE_BENEFITS,
        queries: [Query.select(["*", "operator.$id"]), Query.orderDesc("$createdAt"), Query.limit(1000)],
      });
      return response.rows;
    } catch (error) {
      console.error("Erro ao listar benefícios:", error);
      return [];
    }
  },
  /** Cria (sem id) ou edita no servidor; se já existir mensalidade em aberto no mês escolhido, ela é regerada com o benefício. */
  async save(benefitId: string | undefined, data: IBenefitDraft): Promise<IBenefitSaveResult> {
    const response = await callAction<{ benefit: IBenefit; regeneratedPayment?: boolean }>("benefit.save", { benefitId, data });
    return {
      benefit: response.benefit,
      regeneratedPayment: Boolean(response.regeneratedPayment),
    };
  },
  async remove(benefitId: string): Promise<void> {
    await callAction("benefit.delete", { benefitId });
  },
};
