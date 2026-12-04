// XP, nível, prestígio e insígnias saem da tabela operators (que o próprio operador edita) para operator_progress,
// que só o servidor (função General) escreve.
//   node scripts/migrate_progress.mjs [--dry] [--target cloud]
// ADITIVA e segura com o app atual no ar: as colunas antigas de operators continuam como estão (o app novo deixa de usá-las).
// Pode rodar de novo: tabela, colunas e linhas que já existem são puladas (não sobrescreve progresso já gravado pelo servidor).
import { endpoint, project, DB, key, dry, describeTarget } from './lib/target.mjs'

console.log('Alvo:', describeTarget())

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

const listAll = async (table) => {
  const rows = []
  for (let offset = 0; ; offset += 100) {
    const page = must(await call('GET', `${T(table)}/rows?${q({ method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`), `listar ${table}`)
    rows.push(...(page.rows ?? []))
    if ((page.rows ?? []).length < 100) return rows
  }
}

// 1) tabela: usuários só leem; ninguém do app escreve
const exists = (await call('GET', T('operator_progress'))).status === 200
if (exists) console.log('= tabela operator_progress já existe')
else if (dry) console.log('+ (dry) criaria a tabela operator_progress (leitura para usuários, sem escrita)')
else {
  must(await call('POST', `/tablesdb/${DB}/tables`, { tableId: 'operator_progress', name: 'Progresso dos operadores', permissions: ['read("users")'], rowSecurity: false, enabled: true }), 'criar operator_progress')
  console.log('+ tabela operator_progress criada')
  await sleep(1500)
}

// 2) colunas
const ensureColumn = async (type, body) => {
  const listed = await call('GET', `${T('operator_progress')}/columns?queries[]=%7B%22method%22%3A%22limit%22%2C%22values%22%3A%5B500%5D%7D`)
  if (listed.status === 404 && dry) return console.log(`+ (dry) criaria operator_progress.${body.key}`)
  if ((must(listed, 'colunas').columns ?? []).some((c) => c.key === body.key)) return console.log(`= operator_progress.${body.key} já existe`)
  if (dry) return console.log(`+ (dry) criaria operator_progress.${body.key}`)
  // texto: tipo novo ("varchar") primeiro; "string" só se o servidor for antigo e recusar
  const kinds = type === 'string' ? ['varchar', 'string'] : [type]
  let created
  for (const kind of kinds) {
    created = await call('POST', `${T('operator_progress')}/columns/${kind}`, body)
    if (created.status < 400 || ![400, 404, 405].includes(created.status)) break
  }
  must(created, `criar operator_progress.${body.key}`)
  console.log(`+ coluna operator_progress.${body.key} criada`)
}
await ensureColumn('integer', { key: 'xp', required: false, default: 0 })
await ensureColumn('integer', { key: 'level', required: false, default: 1 })
await ensureColumn('integer', { key: 'prestige', required: false, default: 0 })
await ensureColumn('string', { key: 'badges', size: 255, required: false, array: true })

if (!dry) {
  for (let i = 0; i < 60; i++) {
    const columns = must(await call('GET', `${T('operator_progress')}/columns?queries[]=%7B%22method%22%3A%22limit%22%2C%22values%22%3A%5B500%5D%7D`), 'colunas').columns ?? []
    if (columns.every((c) => c.status === 'available')) break
    await sleep(1500)
  }
}

// 3) copia o progresso atual de cada operador (uma linha por operador, com o mesmo id)
const operators = await listAll('operators')
const have = new Set(exists || !dry ? (await listAll('operator_progress')).map((row) => row.$id) : [])
let copied = 0
for (const operator of operators) {
  if (have.has(operator.$id)) continue
  copied++
  if (dry) continue
  must(await call('POST', `${T('operator_progress')}/rows`, {
    rowId: operator.$id,
    data: { xp: operator.xp ?? 0, level: operator.level ?? 1, prestige: operator.prestige ?? 0, badges: operator.badges ?? [] },
    permissions: [],
  }), `progresso de ${operator.$id}`)
}
console.log(`${dry ? '(dry) ' : ''}progresso copiado: ${copied} de ${operators.length} operadores`)
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído. Publique a função General e o app novo.')
