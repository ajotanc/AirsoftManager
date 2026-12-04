import { ID, type Models } from "appwrite";
import { createOwned, upsertOwned } from "@/services/owned";
import { callGeneral } from "@/services/general";
import { tables, DATABASE_ID } from "@/services/appwrite";
import type { IOperator } from "./operator";
import type { IEvent } from "./event";

export const TABLE_FEEDBACKS = "feedbacks";

export interface IFeedback<Op = string | IOperator, Ev = string | IEvent> extends Models.Row {
  comment: string;
  stars: number;
  likes: string[];
  operator: Op;
  event: Ev;
}

export const FeedbackService = {
  async create(data: IFeedback): Promise<IFeedback> {
    return await createOwned(TABLE_FEEDBACKS, ID.unique(), data);
  },
  async upsert(
    rowId: string | undefined,
    data: IFeedback,
  ): Promise<IFeedback> {
    try {
      const id = rowId || ID.unique();

      return await upsertOwned(TABLE_FEEDBACKS, id, data);
    } catch (error) {
      console.error("Erro no upsert:", error);
      throw error;
    }
  },
  /** Curtir/descurtir no servidor: só a função mexe nas curtidas de um feedback que é de outro operador. */
  async toggleLike(rowId: string, _operatorId: string, _currentLikes: string[]) {
    return (await callGeneral<{ feedback: IFeedback }>("feedback.like", { feedbackId: rowId })).feedback;
  },
  async delete(rowId: string): Promise<{}> {
    return await tables.deleteRow({
      databaseId: DATABASE_ID,
      tableId: TABLE_FEEDBACKS,
      rowId,
    });
  },
};