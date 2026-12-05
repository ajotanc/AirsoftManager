import { Query, type Models } from "appwrite";
import { DATABASE_ID, listAllRows } from "@/services/appwrite";
import { callAction } from "@/services/action";
import type { Capability } from "@/constants/permissions";

export const TABLE_ROLES = "roles";

/** Cargo configurável. O id da linha é a chave do cargo (a mesma que fica em operators.role). */
export interface IRole extends Models.Row {
  name: string;
  description?: string;
  capabilities: Capability[];
  /** O sistema depende dele (cadastro, matrícula): pode mudar as capacidades, não pode apagar. */
  system: boolean;
  /** Tem sempre todas as capacidades e não é editado nem apagado (Administrador). */
  locked: boolean;
  /** Acesso de visitante: perfil de convidado, sem escola, loadout, financeiro nem mensalidade. */
  limited?: boolean;
}

export interface IRoleDraft {
  /** Só para cargo novo: letras minúsculas, números e "_" (ex.: "locutor"). Em edição é a chave do cargo. */
  key: string;
  name: string;
  description?: string;
  capabilities: Capability[];
  limited?: boolean;
}

/** Sugere a chave do cargo a partir do nome ("Gestão de Mídia" -> "gestao_de_midia"). */
export const suggestRoleKey = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^[0-9_]+/, "")
    .slice(0, 36);

export const RoleService = {
  async list(): Promise<IRole[]> {
    try {
      const response = await listAllRows<IRole>({
        databaseId: DATABASE_ID,
        tableId: TABLE_ROLES,
        queries: [Query.orderAsc("name"), Query.limit(1000)],
      });
      return response.rows;
    } catch (error) {
      console.error("Erro ao listar cargos:", error);
      return [];
    }
  },
  /** Quantos operadores há em cada cargo (para avisar antes de apagar). */
  async countByRole(): Promise<Record<string, number>> {
    const response = await listAllRows<Models.Row & { role: string }>({
      databaseId: DATABASE_ID,
      tableId: "operators",
      queries: [Query.select(["role"]), Query.limit(1000)],
    });
    return response.rows.reduce<Record<string, number>>((counts, row) => ({ ...counts, [row.role]: (counts[row.role] ?? 0) + 1 }), {});
  },
  /** Cria ou edita o cargo no servidor; ele atualiza os rótulos de todos que o têm. */
  async save(draft: IRoleDraft): Promise<{ role: IRole; updated: number }> {
    return await callAction<{ role: IRole; updated: number }>("role.save", draft);
  },
  async remove(key: string): Promise<void> {
    await callAction("role.delete", { key });
  },
};
