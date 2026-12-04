import { readFileSync } from "node:fs";

export const env = Object.fromEntries(
  readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);

/** Consulta o Appwrite com a chave de API (só para preparar/conferir dados dos testes; nunca no navegador). */
export async function rows(table: string, attribute: string, value: string) {
  const q = encodeURIComponent(JSON.stringify({ method: "equal", attribute, values: [value] }));
  const res = await fetch(`${env.VITE_APPWRITE_ENDPOINT}/tablesdb/${env.VITE_APPWRITE_DATABASE_ID}/tables/${table}/rows?queries[]=${q}`, {
    headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY! },
  });
  return ((await res.json()) as { rows?: Record<string, any>[] }).rows ?? [];
}

/** Progresso (XP, nível, prestígio, insígnias) do operador, como o servidor gravou. */
export async function progressOf(operatorId: string) {
  const [row] = await rows("operator_progress", "$id", operatorId);
  return { xp: (row?.xp ?? 0) as number, level: (row?.level ?? 1) as number, prestige: (row?.prestige ?? 0) as number, badges: (row?.badges ?? []) as string[] };
}

/** Chama a API do Appwrite COMO o usuário de teste (cookies da sessão), igual ao app: para provar o que ele pode ou não fazer. */
export async function asUser(cookies: string, method: string, path: string, body?: unknown) {
  let response: Response;
  for (let attempt = 1; ; attempt++) {
    response = await fetch(`${env.VITE_APPWRITE_ENDPOINT}${path}`, {
      method,
      headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "Content-Type": "application/json", "X-Fallback-Cookies": cookies },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status !== 429 || attempt === 5) break; // limite de requisições do Appwrite (por minuto): espera a janela passar e tenta de novo
    await new Promise((resolve) => setTimeout(resolve, 5000 * attempt));
  }
  return { status: response.status, json: (await response.json().catch(() => ({}))) as Record<string, any> };
}

/** Define as estrelas (rating) de um operador direto no banco, para testar a graduação. */
export async function setRating(operatorId: string, rating: number | null) {
  await fetch(`${env.VITE_APPWRITE_ENDPOINT}/tablesdb/${env.VITE_APPWRITE_DATABASE_ID}/tables/operators/rows/${operatorId}`, {
    method: "PATCH",
    headers: { "X-Appwrite-Project": env.VITE_APPWRITE_PROJECT_ID!, "X-Appwrite-Key": env.APPWRITE_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({ data: { rating } }),
  });
}
