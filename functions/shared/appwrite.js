// Cliente mínimo do Appwrite (REST) para a função: sem dependências, usa a chave dinâmica da própria execução.

export function createApi(context) {
  const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT;
  const project = process.env.APPWRITE_FUNCTION_PROJECT_ID;
  const key = context.req.headers['x-appwrite-key'] || process.env.APPWRITE_FUNCTION_API_KEY;
  const database = process.env.DATABASE_ID;

  if (!endpoint || !project || !key || !database) {
    throw new Error('Função sem endpoint, projeto, chave ou DATABASE_ID configurados.');
  }

  const request = async (method, path, body) => {
    const response = await fetch(`${endpoint}${path}`, {
      method,
      headers: { 'X-Appwrite-Project': project, 'X-Appwrite-Key': key, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(json.message || `Appwrite respondeu ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return json;
  };

  const base = (table) => `/tablesdb/${database}/tables/${table}/rows`;
  const query = (...queries) => queries.map((q) => `queries[]=${encodeURIComponent(JSON.stringify(q))}`).join('&');

  return {
    query,
    /** Lê todas as linhas da consulta, de 100 em 100 (o Appwrite limita cada página). */
    async listAll(table, ...queries) {
      const rows = [];
      for (let offset = 0; ; offset += 100) {
        const page = await request('GET', `${base(table)}?${query(...queries, { method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`);
        rows.push(...(page.rows ?? []));
        if ((page.rows ?? []).length < 100) return rows;
      }
    },
    get: (table, id, ...queries) => request('GET', `${base(table)}/${id}${queries.length ? `?${query(...queries)}` : ''}`),
    create: (table, data, permissions = [], rowId = 'unique()') => request('POST', base(table), { rowId, data, permissions }),
    remove: (table, id) => request('DELETE', `${base(table)}/${id}`),
    update: (table, id, data) => request('PATCH', `${base(table)}/${id}`, { data }),
    /** O papel vira rótulo (label) da conta: é ele que as permissões das tabelas leem, e só o servidor consegue gravar. */
    setLabels: (userId, labels) =>
      request('PUT', `/users/${userId}/labels`, { labels }).catch((error) => {
        if (error.status !== 404) throw error; // operador sem conta (linha órfã): não há rótulo para gravar
      }),
  };
}
