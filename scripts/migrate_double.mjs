// Campos com casas decimais passam a ser "double" (o Appwrite 2.x aceita; os de dinheiro já eram). Sobram três:
//   settings.monthly_fee   (integer: perdia os centavos da mensalidade)
//   arsenals.joule         (string "1.40")
//   maintenance.joule      (string "1.40")
//   node scripts/migrate_double.mjs [--dry] [--target cloud]
// (A API cria coluna double pelo endpoint "float": o tipo gravado e mostrado é "double".)
// Como o Appwrite não troca o tipo de uma coluna, o script cria uma coluna "double" temporária, copia os valores, apaga a antiga e dá a
// ela o nome da antiga. ATENÇÃO: o app antigo grava "joule" como texto e a mensalidade como inteiro; rode depois de publicar o app novo
// (ou com o app em manutenção). Pode rodar de novo: coluna que já é double é pulada.
import { endpoint, project, DB, key, dry, describeTarget } from './lib/target.mjs'

console.log('Alvo:', describeTarget())

const TARGETS = [
  { table: 'settings', column: 'monthly_fee' },
  { table: 'arsenals', column: 'joule' },
  { table: 'maintenance', column: 'joule' },
]

const call = async (method, path, body) => {
  const res = await fetch(`${endpoint}${path}`, { method, headers: { 'X-Appwrite-Project': project, 'X-Appwrite-Key': key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  return { status: res.status, json: await res.json().catch(() => ({})) }
}
const must = (r, what) => {
  if (r.status >= 400) throw new Error(`${what}: ${r.status} ${r.json.message ?? ''}`)
  return r.json
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const T = (table) => `/tablesdb/${DB}/tables/${table}`
const q = (...queries) => queries.map((x) => `queries[]=${encodeURIComponent(JSON.stringify(x))}`).join('&')
const columnsOf = async (table) => must(await call('GET', `${T(table)}/columns?${q({ method: 'limit', values: [500] })}`), `colunas de ${table}`).columns ?? []
const waitFor = async (table, test, what) => {
  for (let i = 0; i < 90; i++) {
    if (test(await columnsOf(table))) return
    await sleep(1500)
  }
  throw new Error(`tempo esgotado: ${what}`)
}
const listAll = async (table) => {
  const rows = []
  for (let offset = 0; ; offset += 100) {
    const page = must(await call('GET', `${T(table)}/rows?${q({ method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`), `listar ${table}`)
    rows.push(...(page.rows ?? []))
    if ((page.rows ?? []).length < 100) return rows
  }
}
// "1,40" e "1.40" viram 1.4; vazio ou inválido vira nulo
const toNumber = (value) => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(String(value).replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

for (const { table, column } of TARGETS) {
  const exists = (await call('GET', T(table))).status === 200
  if (!exists) { console.log(`= ${table} não existe: pulado`); continue }
  const columns = await columnsOf(table)
  const current = columns.find((c) => c.key === column)
  if (!current) { console.log(`= ${table}.${column} não existe: pulado`); continue }
  if (current.type === 'double') { console.log(`= ${table}.${column} já é double`); continue }

  const tmp = `${column}_d`
  console.log(`${dry ? '(dry) ' : ''}${table}.${column}: ${current.type} -> double`)
  if (dry) continue

  const indexes = (must(await call('GET', `${T(table)}/indexes`), `índices de ${table}`).indexes ?? []).filter((index) => index.columns.includes(column))
  if (indexes.length) throw new Error(`${table}.${column} tem índice (${indexes.map((i) => i.key).join(', ')}): apague e recrie à mão depois da conversão.`)

  if (!columns.some((c) => c.key === tmp)) must(await call('POST', `${T(table)}/columns/float`, { key: tmp, required: false }), `criar ${table}.${tmp}`)
  await waitFor(table, (list) => list.find((c) => c.key === tmp)?.status === 'available', `${table}.${tmp} disponível`)

  let copied = 0
  for (const row of await listAll(table)) {
    const value = toNumber(row[column])
    if (value === null) continue
    must(await call('PATCH', `${T(table)}/rows/${row.$id}`, { data: { [tmp]: value } }), `copiar ${table}/${row.$id}`)
    copied++
  }
  console.log(`  ${copied} valor(es) copiado(s)`)

  must(await call('DELETE', `${T(table)}/columns/${column}`), `apagar ${table}.${column}`)
  await waitFor(table, (list) => !list.some((c) => c.key === column), `${table}.${column} removida`)
  must(await call('PATCH', `${T(table)}/columns/float/${tmp}`, { required: false, default: null, newKey: column }), `renomear ${table}.${tmp}`)
  await waitFor(table, (list) => list.find((c) => c.key === column)?.status === 'available' && !list.some((c) => c.key === tmp), `${table}.${column} renomeada`)
  console.log(`  ok: ${table}.${column} agora é double`)
}
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído.')
