import type { Models } from "appwrite";
import { DATABASE_ID, tables } from "@/services/appwrite";
import { callGeneral } from "@/services/general";

/**
 * Cria uma linha "do operador" (arsenal, loadout, veículo, nota, participação...) pelo servidor: ele confere que o cadastro é em nome
 * de quem está logado e dá ao dono a permissão de alterar/apagar. Ver functions/General/src/ownership.js.
 */
export async function createOwned<T extends Models.Row = Models.DefaultRow>(tableId: string, rowId: string, data: object): Promise<T> {
  return (await callGeneral<{ row: T }>("row.create", { table: tableId, rowId, data })).row;
}

/** Altera a linha (pela permissão do dono) ou, se ainda não existe, cria pelo servidor. */
export async function upsertOwned<T extends Models.Row = Models.DefaultRow>(tableId: string, rowId: string, data: object): Promise<T> {
  try {
    return await tables.updateRow<T>({ databaseId: DATABASE_ID, tableId, rowId, data: data as never });
  } catch (error) {
    if ((error as { code?: number }).code !== 404) throw error;
    return createOwned<T>(tableId, rowId, data);
  }
}
