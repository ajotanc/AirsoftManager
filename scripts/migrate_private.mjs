// Dados pessoais e de saúde saem da tabela operators (que todo usuário logado lê) para operator_private
// (só o dono, admin, administrativo e eventos leem; só a função operators escreve).
//   node scripts/migrate_private.mjs create [--dry] [--target cloud]   cria a tabela e copia os dados (ADITIVO, seguro com o app atual no ar)
//   node scripts/migrate_private.mjs drop   [--dry] [--target cloud]   apaga as colunas antigas de operators (CPF, saúde... e xp/nível/prestígio/insígnias, que já vivem em operator_progress)
//                                                                      DESTRUTIVO e QUEBRA o app antigo: só depois de publicar o app novo. Confere a cópia antes e para se faltar algo.
// Pode rodar de novo: o que já existe é pulado.
import { endpoint, project, DB, key, dry, describeTarget, flags } from './lib/target.mjs'

console.log('Alvo:', describeTarget())
const mode = flags.find((f) => ['create', 'drop'].includes(f))
if (!mode) throw new Error('Use "create" ou "drop".')

const PRIVATE = ['identity', 'general_registration', 'blood_type', 'mother_name', 'father_name', 'cep', 'address', 'address_number', 'neighborhood', 'city', 'state',
  'health_plan', 'health_plan_name', 'health_plan_number', 'emergency_contact', 'emergency_contact_phone', 'allergies', 'continuous_medication', 'medication_details']
const LEGACY_PROGRESS = ['xp', 'level', 'prestige', 'badges']
const PERMISSIONS = ['read("label:admin")', 'read("label:administrative")']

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
const listAll = async (table) => {
  const rows = []
  for (let offset = 0; ; offset += 100) {
    const page = must(await call('GET', `${T(table)}/rows?${q({ method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`), `listar ${table}`)
    rows.push(...(page.rows ?? []))
    if ((page.rows ?? []).length < 100) return rows
  }
}
const filled = (value) => value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0)

const operatorColumns = await columnsOf('operators')

if (mode === 'create') {
  const exists = (await call('GET', T('operator_private'))).status === 200
  if (exists) console.log('= tabela operator_private já existe')
  else if (dry) console.log('+ (dry) criaria a tabela operator_private')
  else {
    must(await call('POST', `/tablesdb/${DB}/tables`, { tableId: 'operator_private', name: 'Dados pessoais dos operadores', permissions: PERMISSIONS, rowSecurity: true, enabled: true }), 'criar operator_private')
    console.log('+ tabela operator_private criada')
    await sleep(1500)
  }

  const have = new Set(exists || !dry ? (await columnsOf('operator_private')).map((c) => c.key) : [])
  for (const name of PRIVATE) {
    const source = operatorColumns.find((c) => c.key === name)
    if (!source) { console.log(`= operators.${name} já não existe: nada a copiar`); continue }
    if (have.has(name)) continue
    if (dry) { console.log(`+ (dry) criaria operator_private.${name}`); continue }
    const body = { key: name, required: false, ...(source.array ? { array: true } : {}), ...(source.size ? { size: source.size } : {}) }
    const kinds = source.type === 'string' ? ['varchar', 'string'] : [source.type]
    let created
    for (const kind of kinds) {
      created = await call('POST', `${T('operator_private')}/columns/${kind}`, body)
      if (created.status < 400 || ![400, 404, 405].includes(created.status)) break
    }
    must(created, `criar operator_private.${name}`)
    console.log(`+ coluna operator_private.${name} criada`)
  }
  if (!dry) {
    for (let i = 0; i < 60; i++) {
      if ((await columnsOf('operator_private')).every((c) => c.status === 'available')) break
      await sleep(1500)
    }
  }

  // copia: uma linha por operador (mesmo id), legível pelo próprio operador; não sobrescreve o que a função já gravou
  const operators = await listAll('operators')
  const done = new Set(exists || !dry ? (await listAll('operator_private')).map((row) => row.$id) : [])
  let copied = 0
  for (const operator of operators) {
    if (done.has(operator.$id)) continue
    const data = Object.fromEntries(PRIVATE.filter((name) => filled(operator[name])).map((name) => [name, operator[name]]))
    if (Object.keys(data).length === 0) continue
    copied++
    if (dry) continue
    must(await call('POST', `${T('operator_private')}/rows`, { rowId: operator.$id, data, permissions: [`read("user:${operator.$id}")`] }), `copiar ${operator.$id}`)
  }
  console.log(`${dry ? '(dry) ' : ''}dados pessoais copiados: ${copied} de ${operators.length} operadores`)
} else {
  const operators = await listAll('operators')
  const privateRows = new Map((await listAll('operator_private')).map((row) => [row.$id, row]))
  const progressRows = new Map((await listAll('operator_progress')).map((row) => [row.$id, row]))
  const missing = []
  for (const operator of operators) {
    for (const name of PRIVATE) if (filled(operator[name]) && JSON.stringify(privateRows.get(operator.$id)?.[name]) !== JSON.stringify(operator[name])) missing.push(`${operator.$id}.${name}`)
    if (['xp', 'level', 'prestige'].some((name) => operator[name] > (name === 'level' ? 1 : 0)) && !progressRows.has(operator.$id)) missing.push(`${operator.$id}.progress`)
  }
  if (missing.length) {
    console.error(`Há ${missing.length} valor(es) que ainda não foram copiados (ex.: ${missing.slice(0, 5).join(', ')}). Rode "create" e confira antes de apagar as colunas.`)
    process.exit(1)
  }
  for (const name of [...PRIVATE, ...LEGACY_PROGRESS]) {
    if (!operatorColumns.some((c) => c.key === name)) { console.log(`= operators.${name} já foi apagada`); continue }
    if (dry) { console.log(`- (dry) apagaria operators.${name}`); continue }
    must(await call('DELETE', `${T('operators')}/columns/${name}`), `apagar operators.${name}`)
    console.log(`- coluna operators.${name} apagada`)
    await sleep(400)
  }
}
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído.')
