import { ExecutionMethod } from "appwrite";
import { functions } from "@/services/appwrite";
import { functionOf } from "@/constants/functions";

/** Erro devolvido por uma função do servidor (functions/): `code` para o app decidir, `message` pronta para o usuário. */
export class ActionError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ActionError";
    this.code = code;
  }
}

/**
 * Chama uma ação no servidor (onde o app não consegue fraudar). A função é escolhida pelo nome da ação (constants/functions.ts).
 */
export async function callAction<T>(action: string, payload?: unknown): Promise<T> {
  // 429 = limite de requisições do Appwrite: espera um pouco e tenta de novo (até 3 vezes) em vez de falhar na cara do usuário
  let execution;
  for (let attempt = 1; ; attempt++) {
    try {
      execution = await functions.createExecution({
        functionId: functionOf(action),
        body: JSON.stringify({ action, payload }),
        async: false,
        method: ExecutionMethod.POST,
        headers: { "content-type": "application/json" },
      });
      break;
    } catch (error) {
      if ((error as { code?: number }).code !== 429 || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }

  let body: { ok?: boolean; code?: string; message?: string } = {};
  try {
    body = JSON.parse(execution.responseBody || "{}");
  } catch {
    // resposta que não é JSON (ex.: erro da plataforma): cai no erro genérico abaixo
  }

  if (!body.ok) {
    throw new ActionError(body.code ?? "server_error", body.message ?? "Não foi possível concluir agora. Tente novamente.");
  }

  return body as T;
}
