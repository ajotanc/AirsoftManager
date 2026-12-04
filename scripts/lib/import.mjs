// Apoio à importação do Cloud para outro Appwrite: leitura paginada, troca dos links de arquivos e comparação.

export const query = (method, ...values) => 'queries[]=' + encodeURIComponent(JSON.stringify({ method, values }))

/** Cliente mínimo da API; qualquer resposta de erro interrompe (uma lista que falhou não pode parecer vazia). */
export const client = ({ endpoint, project, key }) => {
  const call = async (path, method = 'GET', body) => {
    const response = await fetch(endpoint + path, {
      method,
      redirect: 'error',
      headers: { 'X-Appwrite-Project': project, 'X-Appwrite-Key': key, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    const json = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(`${method} ${endpoint}${path.split('?')[0]} -> ${response.status} ${json.message ?? ''}`)
    return json
  }
  const list = async (path, field, extra = []) => {
    const items = []
    for (;;) {
      const cursor = items.length ? [query('cursorAfter', items.at(-1).$id)] : []
      const page = (await call(`${path}?${[query('limit', 100), ...extra, ...cursor].join('&')}`))[field]
      items.push(...page)
      if (page.length < 100) return items
    }
  }
  const download = async (path) => {
    const response = await fetch(endpoint + path, { redirect: 'error', headers: { 'X-Appwrite-Project': project, 'X-Appwrite-Key': key } })
    if (!response.ok) throw new Error(`GET ${endpoint}${path} -> ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
  }
  return { call, list, download }
}

/** Linhas de uma tabela com os ids dos relacionamentos (sem o select eles não vêm). */
export const listRows = (api, database, table) => {
  // O lado "muitos" de um relacionamento de mão dupla já é coberto pela coluna da outra tabela.
  const many = (c) => c.twoWay && ((c.relationType === 'oneToMany' && c.side === 'parent') || (c.relationType === 'manyToOne' && c.side === 'child'))
  const related = table.columns.filter((c) => c.type === 'relationship' && !many(c)).map((c) => `${c.key}.$id`)
  return api.list(`/tablesdb/${database}/tables/${table.$id}/rows`, 'rows', related.length ? [query('select', '*', ...related)] : [])
}

/** Troca endpoint e projeto nos links de arquivo; devolve o próprio valor quando não há o que trocar. */
export const rewriteUrl = (value, from, to) => {
  if (Array.isArray(value)) {
    const next = value.map((item) => rewriteUrl(item, from, to))
    return next.some((item, i) => item !== value[i]) ? next : value
  }
  if (typeof value !== 'string' || !value.startsWith(`${from.endpoint}/storage/`)) return value
  const url = new URL(to.endpoint + value.slice(from.endpoint.length))
  if (url.searchParams.get('project') === from.project) url.searchParams.set('project', to.project)
  return url.toString()
}

/** Colunas de uma linha que ainda apontam para a origem, já com o link novo. */
export const rewriteRow = (row, from, to) => Object.fromEntries(
  Object.entries(row)
    .filter(([name]) => !name.startsWith('$'))
    .map(([name, value]) => [name, value, rewriteUrl(value, from, to)])
    .filter(([, value, next]) => next !== value)
    .map(([name, , next]) => [name, next]),
)

// Relacionamentos podem vir expandidos: o que importa é o id.
const plain = (value) => {
  if (Array.isArray(value)) return value.some((item) => item?.$id) ? value.map(plain).sort() : value.map(plain)
  return value && typeof value === 'object' ? value.$id ?? value : value
}

/**
 * Compara duas listas com `$id`. `missing` e `extra` são ids; `changed` conta, por campo presente nos dois lados,
 * quantos itens têm valor diferente; `absent` lista campos da origem que o destino não tem.
 */
export const compare = (source, target, normalize = (value) => value) => {
  const byId = new Map(target.map((item) => [item.$id, item]))
  const ids = new Set(source.map((item) => item.$id))
  const changed = {}
  const absent = new Set()
  for (const item of source) {
    const other = byId.get(item.$id)
    if (!other) continue
    for (const [name, value] of Object.entries(item)) {
      if (name.startsWith('$') && name !== '$createdAt' && name !== '$permissions') continue
      if (!(name in other)) absent.add(name)
      else if (JSON.stringify(plain(normalize(value))) !== JSON.stringify(plain(other[name]))) changed[name] = (changed[name] ?? 0) + 1
    }
  }
  return {
    missing: source.filter((item) => !byId.has(item.$id)).map((item) => item.$id),
    extra: target.filter((item) => !ids.has(item.$id)).map((item) => item.$id),
    changed,
    absent: [...absent],
  }
}
