import { tables, DATABASE_ID, listAllRows } from "@/services/appwrite";
import { callGeneral } from "@/services/general";
import { Query, type Models } from "appwrite";
import type { IOperator } from "./operator";

export const TABLE_SKILL_RATINGS = "skill_ratings";

export interface IRating<VOp = string | IOperator, TOp = string | IOperator>
  extends Models.Row {
  voter: VOp;
  target: TOp;
  attributes: string;
  selected?: IOperator;
}

export const RatingService = {
  async row(rowId: string): Promise<IRating> {
    try {
      return await tables.getRow<IRating>({
        databaseId: DATABASE_ID,
        tableId: TABLE_SKILL_RATINGS,
        rowId,
      });
    } catch (error) {
      console.error("Erro ao buscar arsenal:", error);
      return {} as IRating;
    }
  },
  async list(): Promise<IRating[]> {
    try {
      const response = await listAllRows<IRating>({
        databaseId: DATABASE_ID,
        tableId: TABLE_SKILL_RATINGS,
        queries: [Query.limit(1000), Query.orderDesc("$createdAt")],
      });

      return response.rows;
    } catch (error) {
      console.error("Erro ao buscar arsenais:", error);
      return [];
    }
  },
  /** Dá (ou refaz) a nota a um companheiro no servidor: uma nota por par, de 1 a 5 em cada habilidade. */
  async upsert(_rowId: string | undefined, data: Partial<IRating>): Promise<IRating> {
    return (await callGeneral<{ rating: IRating }>("rating.save", { target: data.target, attributes: data.attributes })).rating;
  },
  /** Retira a própria nota. */
  async delete(rowId: string): Promise<{}> {
    return await callGeneral("rating.delete", { ratingId: rowId });
  },
  async getRatingsForTarget(
    targetId: string
  ): Promise<{ rows: IRating[]; total: number }> {
    try {
      return await listAllRows<IRating>({
        databaseId: DATABASE_ID,
        tableId: TABLE_SKILL_RATINGS,
        queries: [Query.limit(1000), Query.equal("target", targetId)],
      });
    } catch (error) {
      console.error("Erro ao buscar arsenais:", error);
      return { rows: [], total: 0 };
    }
  },
  async getRatingsForVoter(voterId: string): Promise<IRating[]> {
    try {
      const response = await listAllRows<IRating>({
        databaseId: DATABASE_ID,
        tableId: TABLE_SKILL_RATINGS,
        queries: [Query.limit(1000), 
          Query.select(["*", "voter.*", "target.*"]),
          Query.equal("voter", voterId),
        ],
      });

      return response.rows;
    } catch (error) {
      console.error("Erro ao buscar arsenais:", error);
      return [];
    }
  },
  getTierByScore(score: number): {
    label: string;
    backgroundColor: string;
    color: string;
  } {
    if(score >= 5.0)
      return { label: "LENDÁRIO", backgroundColor: "#dc143c", color: '#fff' };
    if (score >= 4.5)
      return { label: "ELITE", backgroundColor: "#7c4dff", color: '#fff' };
    if (score >= 3.5)
      return { label: "VETERANO", backgroundColor: "#daa520", color: '#111' };
    if (score >= 2.0)
      return { label: "OPERADOR", backgroundColor: "#081534", color: '#fff' };
    
    return { label: "RECRUTA", backgroundColor: "#388E3C", color: '#fff' };
  },
};
