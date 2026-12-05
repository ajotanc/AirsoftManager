// Cargos configuráveis: cria a tabela `roles` e cadastra os cargos padrão (functions/shared/capabilities.js).
//   node scripts/migrate_roles.mjs [--dry] [--target cloud]
// ADITIVA e segura com o app atual no ar (nada lê essa tabela ainda). Pode rodar de novo: cargo que já existe NÃO é sobrescrito
// (assim o que você editou em Configurações não se perde). Confere também se todo operador tem um cargo cadastrado.
import { endpoint, project, DB, key, dry, describeTarget } from './lib/target.mjs'
import { DEFAULT_ROLES } from '../functions/shared/capabilities.js'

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
const T = `/tablesdb/${DB}/tables/roles`
const q = (...queries) => queries.map((x) => `queries[]=${encodeURIComponent(JSON.stringify(x))}`).join('&')

// 1) tabela: todo usuário lê; ninguém do app escreve (só a função operators, com a chave dela)
const exists = (await call('GET', T)).status === 200
if (exists) console.log('= tabela roles já existe')
else if (dry) console.log('+ (dry) criaria a tabela roles (leitura para usuários, sem escrita)')
else {
  must(await call('POST', `/tablesdb/${DB}/tables`, { tableId: 'roles', name: 'Cargos', permissions: ['read("users")'], rowSecurity: false, enabled: true }), 'criar roles')
  console.log('+ tabela roles criada')
  await sleep(1500)
}

// 2) colunas
const columns = [
  { kind: 'string', body: { key: 'name', size: 80, required: false } },
  { kind: 'string', body: { key: 'description', size: 255, required: false } },
  { kind: 'string', body: { key: 'capabilities', size: 64, required: false, array: true } },
  { kind: 'boolean', body: { key: 'system', required: false, default: false } },
  { kind: 'boolean', body: { key: 'locked', required: false, default: false } },
  { kind: 'boolean', body: { key: 'limited', required: false } }, // acesso de visitante
]
const columnsNow = async () => ((await call('GET', `${T}/columns?${q({ method: 'limit', values: [500] })}`)).json.columns ?? [])
for (const { kind, body } of columns) {
  if ((await columnsNow()).some((c) => c.key === body.key)) continue
  if (dry) { console.log(`+ (dry) criaria roles.${body.key}`); continue }
  // texto: tipo novo ("varchar") primeiro; "string" só se o servidor for antigo e recusar
  const kinds = kind === 'string' ? ['varchar', 'string'] : [kind]
  let created
  for (const k of kinds) {
    created = await call('POST', `${T}/columns/${k}`, body)
    if (created.status < 400 || ![400, 404, 405].includes(created.status)) break
  }
  must(created, `criar roles.${body.key}`)
  console.log(`+ coluna roles.${body.key} criada`)
}
if (!dry) {
  for (let i = 0; i < 60; i++) {
    if ((await columnsNow()).every((c) => c.status === 'available')) break
    await sleep(1500)
  }
}

// 3) cargos padrão (o id da linha é a chave do cargo, a mesma que fica em operators.role)
const have = new Set(exists || !dry ? ((await call('GET', `${T}/rows?${q({ method: 'limit', values: [200] })}`)).json.rows ?? []).map((row) => row.$id) : [])
let created = 0
for (const role of DEFAULT_ROLES) {
  if (have.has(role.key)) { console.log(`= cargo ${role.key} já existe`); continue }
  created++
  if (dry) { console.log(`+ (dry) cadastraria o cargo ${role.key} (${role.capabilities.length} capacidades)`); continue }
  must(await call('POST', `${T}/rows`, {
    rowId: role.key,
    data: { name: role.name, description: role.description, capabilities: role.capabilities, system: role.system, locked: role.locked, limited: !!role.limited },
    permissions: [],
  }), `cadastrar ${role.key}`)
  console.log(`+ cargo ${role.key} cadastrado`)
}
// cargo que já existia antes da coluna: recebe o padrão (o que já foi escolhido em Configurações fica)
if (!dry) {
  const rows = must(await call('GET', `${T}/rows?${q({ method: 'limit', values: [200] })}`), 'listar cargos').rows
  for (const row of rows.filter((item) => item.limited === null || item.limited === undefined)) {
    const limited = !!DEFAULT_ROLES.find((role) => role.key === row.$id)?.limited
    must(await call('PATCH', `${T}/rows/${row.$id}`, { data: { limited } }), `acesso do cargo ${row.$id}`)
  }
}
console.log(`${dry ? '(dry) ' : ''}cargos cadastrados: ${created} de ${DEFAULT_ROLES.length}`)

// 4) todo operador precisa ter um cargo que exista (senão ficaria sem nenhuma permissão)
const known = new Set([...have, ...DEFAULT_ROLES.map((role) => role.key)])
const used = new Map()
for (let offset = 0; ; offset += 100) {
  const page = must(await call('GET', `/tablesdb/${DB}/tables/operators/rows?${q({ method: 'select', values: ['role'] }, { method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`), 'listar operadores')
  for (const row of page.rows ?? []) used.set(row.role, (used.get(row.role) ?? 0) + 1)
  if ((page.rows ?? []).length < 100) break
}
const orphans = [...used].filter(([role]) => !known.has(role))
if (orphans.length) console.warn('! cargos em uso sem cadastro:', orphans.map(([role, count]) => `${role} (${count})`).join(', '))
else console.log(`todos os cargos em uso estão cadastrados: ${[...used].map(([role, count]) => `${role}=${count}`).join(', ')}`)
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído.')
