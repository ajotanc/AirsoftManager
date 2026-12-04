import { ExecutionMethod } from "appwrite";
import { functions } from "@/services/appwrite";

/** Erro devolvido pela função "General" (functions/General): `code` para o app decidir, `message` pronta para o usuário. */
export class GeneralError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "GeneralError";
    this.code = code;
  }
}

/**
 * Chama uma ação da função de uso geral, que roda no servidor (onde o app não consegue fraudar).
 * Cada ação está registrada em functions/General/src/main.js.
 */
export async function callGeneral<T>(action: string, payload?: unknown): Promise<T> {
  // 429 = limite de requisições do Appwrite: espera um pouco e tenta de novo (até 3 vezes) em vez de falhar na cara do usuário
  let execution;
  for (let attempt = 1; ; attempt++) {
    try {
      execution = await functions.createExecution({
        functionId: "general",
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
    throw new GeneralError(body.code ?? "server_error", body.message ?? "Não foi possível concluir agora. Tente novamente.");
  }

  return body as T;
}
