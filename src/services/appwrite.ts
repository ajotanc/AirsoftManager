import {
  Client,
  Account,
  TablesDB,
  Storage,
  Functions,
  Realtime,
  Query,
  type Models,
} from "appwrite";

export const PROJECT_ID = import.meta.env.VITE_APPWRITE_PROJECT_ID;
export const DATABASE_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
export const BUCKET_ID = import.meta.env.VITE_APPWRITE_BUCKET_ID;

export const client = new Client();

client
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(PROJECT_ID)
  .setLocale("pt-br"); // idioma dos e-mails do Appwrite (recuperação de senha, verificação)

import { paginate } from "@/functions/paginate";

export const account = new Account(client);
export const tables = new TablesDB(client);
export const storage = new Storage(client);
export const functions = new Functions(client);
export const realtime = new Realtime(client);

interface ListParams {
  databaseId: string;
  tableId: string;
  queries?: string[];
}

/**
 * Como tables.listRows, mas devolve TODAS as linhas da consulta (pede de 100 em 100).
 * O Query.limit/offset da consulta é ignorado: quem chama não precisa mais se preocupar com o limite do Appwrite.
 */
export async function listAllRows<T extends Models.Row = Models.DefaultRow>(params: ListParams) {
  const base = (params.queries ?? []).filter((query) => !query.startsWith("limit(") && !query.startsWith("offset("));
  return paginate<T>(async (offset) => {
    const page = await tables.listRows<T>({ ...params, queries: [...base, Query.limit(100), Query.offset(offset)] });
    return { rows: page.rows, total: page.total };
  }).then(({ rows, total }) => ({ rows, total }) as Models.RowList<T>);
}

export default client;