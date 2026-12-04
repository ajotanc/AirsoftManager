// Segunda rodada da auditoria: presença do mapa e telefone de convidados em tabelas próprias, leitura de pagamentos só do dono,
// notas sem duplicata e arquivos (bucket) só do dono.
//   node scripts/migrate_audit2.mjs create [--dry] [--target cloud]   cria as tabelas, copia os dados, dá ao dono a leitura da própria cobrança,
//                                                                      apaga notas repetidas e dá ao dono dos arquivos a permissão (ADITIVO, seguro com o app atual no ar)
//   node scripts/migrate_audit2.mjs bucket [--dry] [--target cloud]    liga a permissão por arquivo no bucket (QUEBRA o app antigo: só depois de publicar o app novo)
//   node scripts/migrate_audit2.mjs drop   [--dry] [--target cloud]    apaga visitors.phone e operators.is_online/last_seen (DESTRUTIVO, depois de publicar o app novo)
//   --bucket <id>   id do bucket (padrão: VITE_APPWRITE_BUCKET_ID do .env, ou o único bucket do projeto)
// Pode rodar de novo: o que já existe é pulado.
import { readFileSync } from 'node:fs'
import { endpoint, project, DB, key, dry, describeTarget, flags } from './lib/target.mjs'
import { capabilityLabel } from '../functions/General/src/capabilities.js'

console.log('Alvo:', describeTarget())
const mode = flags.find((f) => ['create', 'bucket', 'drop'].includes(f))
if (!mode) throw new Error('Use "create", "bucket" ou "drop".')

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
const idOf = (value) => (value && typeof value === 'object' ? value.$id : value)
const columnsOf = async (table) => must(await call('GET', `${T(table)}/columns?${q({ method: 'limit', values: [500] })}`), `colunas de ${table}`).columns ?? []
const listAll = async (table, ...extra) => {
  const rows = []
  for (let offset = 0; ; offset += 100) {
    const page = must(await call('GET', `${T(table)}/rows?${q(...extra, { method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`), `listar ${table}`)
    rows.push(...(page.rows ?? []))
    if ((page.rows ?? []).length < 100) return rows
  }
}
const changers = (capabilities) => ['update', 'delete'].flatMap((action) => capabilities.map((capability) => `${action}("label:${capabilityLabel(capability)}")`))

const ensureTable = async (tableId, name, permissions, rowSecurity) => {
  const exists = (await call('GET', T(tableId))).status === 200
  if (exists) { console.log(`= tabela ${tableId} já existe`); return true }
  if (dry) { console.log(`+ (dry) criaria a tabela ${tableId}`); return false }
  must(await call('POST', `/tablesdb/${DB}/tables`, { tableId, name, permissions, rowSecurity, enabled: true }), `criar ${tableId}`)
  console.log(`+ tabela ${tableId} criada`)
  await sleep(1500)
  return true
}

const ensureColumn = async (table, kind, body) => {
  const have = (await call('GET', T(table))).status === 200 ? (await columnsOf(table)).map((c) => c.key) : []
  if (have.includes(body.key)) return
  if (dry) { console.log(`+ (dry) criaria ${table}.${body.key}`); return }
  const kinds = kind === 'string' ? ['varchar', 'string'] : [kind]
  let created
  for (const k of kinds) {
    created = await call('POST', `${T(table)}/columns/${k}`, body)
    if (created.status < 400 || ![400, 404, 405].includes(created.status)) break
  }
  must(created, `criar ${table}.${body.key}`)
  console.log(`+ coluna ${table}.${body.key} criada`)
}

const waitColumns = async (table) => {
  if (dry) return
  for (let i = 0; i < 60; i++) {
    if ((await columnsOf(table)).every((c) => c.status === 'available')) return
    await sleep(1500)
  }
}

const bucketId = async () => {
  const fromEnv = flags[flags.indexOf('--bucket') + 1]
  if (flags.includes('--bucket') && fromEnv) return fromEnv
  const envFile = new URL('../.env', import.meta.url)
  const env = Object.fromEntries(readFileSync(envFile, 'utf8').split(/\r?\n/).filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]))
  if (flags.includes('--target') && flags[flags.indexOf('--target') + 1] === 'cloud') {
    const buckets = must(await call('GET', '/storage/buckets'), 'listar buckets').buckets ?? []
    if (buckets.length !== 1) throw new Error(`O projeto tem ${buckets.length} buckets: informe --bucket <id>.`)
    return buckets[0].$id
  }
  return env.VITE_APPWRITE_BUCKET_ID
}

if (mode === 'create') {
  // 1) presença do mapa: cada operador só mexe na própria linha (o id da linha é o id dele)
  await ensureTable('operator_presence', 'Presença dos operadores', ['read("users")'], true)
  await ensureColumn('operator_presence', 'boolean', { key: 'is_online', required: false, default: false })
  await ensureColumn('operator_presence', 'datetime', { key: 'last_seen', required: false })

  // 2) telefone dos convidados: só quem convidou, admin e administrativo leem
  await ensureTable('visitor_private', 'Telefone dos convidados', [`read("label:${capabilityLabel('guests.manage')}")`, ...changers(['guests.manage'])], true)
  const visitorColumns = await columnsOf('visitors')
  const phone = visitorColumns.find((c) => c.key === 'phone')
  if (phone) await ensureColumn('visitor_private', 'string', { key: 'phone', size: phone.size ?? 20, required: false })
  await waitColumns('operator_presence')
  await waitColumns('visitor_private')

  const done = new Set((await call('GET', T('visitor_private'))).status === 200 ? (await listAll('visitor_private')).map((row) => row.$id) : [])
  let copied = 0
  for (const visitor of await listAll('visitors')) {
    if (!visitor.phone || done.has(visitor.$id)) continue
    copied++
    const owner = idOf(visitor.operator)
    if (dry) continue
    must(await call('POST', `${T('visitor_private')}/rows`, {
      rowId: visitor.$id,
      data: { phone: visitor.phone },
      permissions: owner ? [`read("user:${owner}")`, `update("user:${owner}")`, `delete("user:${owner}")`] : [],
    }), `copiar telefone de ${visitor.$id}`)
  }
  console.log(`${dry ? '(dry) ' : ''}telefones de convidados copiados: ${copied}`)

  // 3) cobranças: o operador passa a ler só as próprias (a tabela fecha para os demais em migrate_permissions.mjs lock)
  let granted = 0
  for (const payment of await listAll('payments')) {
    const owner = idOf(payment.operator)
    if (!owner || (payment.$permissions ?? []).includes(`read("user:${owner}")`)) continue
    granted++
    if (!dry) must(await call('PATCH', `${T('payments')}/rows/${payment.$id}`, { permissions: [...new Set([...(payment.$permissions ?? []), `read("user:${owner}")`])] }), `permissão de ${payment.$id}`)
  }
  console.log(`${dry ? '(dry) ' : ''}cobranças com leitura do dono: ${granted}`)

  // 4) notas: uma por par votante/alvo (fica a mais nova)
  const ratings = (await listAll('skill_ratings')).sort((a, b) => new Date(b.$updatedAt) - new Date(a.$updatedAt))
  const seen = new Set()
  let removed = 0
  for (const rating of ratings) {
    const pair = `${idOf(rating.voter)}>${idOf(rating.target)}`
    if (!seen.has(pair)) { seen.add(pair); continue }
    removed++
    if (!dry) must(await call('DELETE', `${T('skill_ratings')}/rows/${rating.$id}`), `apagar nota repetida ${rating.$id}`)
  }
  console.log(`${dry ? '(dry) ' : ''}notas repetidas apagadas: ${removed} de ${ratings.length}`)
} else if (mode === 'bucket') {
  const id = await bucketId()
  const bucket = must(await call('GET', `/storage/buckets/${id}`), 'ler bucket')
  // quem altera/apaga arquivo de outro: capas de evento, comprovantes, notas fiscais, fotos, metas e caixa
  const permissions = ['create("users")', 'read("users")', 'read("guests")', ...changers(['events.manage', 'finance.manage', 'armory.manage', 'operators.manage', 'settings.manage'])]
  console.log(`bucket ${id}: ${bucket.$permissions.length} permissões -> ${permissions.length}, fileSecurity ${bucket.fileSecurity} -> true`)

  // dono de cada arquivo pelo id "<tipo>-<id da linha>": foto (operador), nota fiscal (dono do arsenal), comprovante (dono da cobrança)
  const arsenals = new Map((await listAll('arsenals')).map((row) => [row.$id, idOf(row.operator)]))
  const payments = new Map((await listAll('payments')).map((row) => [row.$id, idOf(row.operator)]))
  const ownerOf = (fileId) => {
    const [type, ...rest] = fileId.split('-')
    const rowId = rest.join('-')
    if (type === 'avatar') return rowId
    if (type === 'nfe') return arsenals.get(rowId)
    if (type === 'payment') return payments.get(rowId)
    return undefined // capas, metas e caixa: só os papéis de gestão
  }
  let files = 0
  for (let offset = 0; ; offset += 100) {
    const page = must(await call('GET', `/storage/buckets/${id}/files?${q({ method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`), 'listar arquivos')
    for (const file of page.files ?? []) {
      const owner = ownerOf(file.$id)
      const wanted = owner ? [`update("user:${owner}")`, `delete("user:${owner}")`] : []
      files++
      if (!dry) must(await call('PUT', `/storage/buckets/${id}/files/${file.$id}`, { name: file.name, permissions: wanted }), `permissão do arquivo ${file.$id}`)
    }
    if ((page.files ?? []).length < 100) break
  }
  console.log(`${dry ? '(dry) ' : ''}arquivos com permissão do dono: ${files}`)
  if (!dry) {
    must(await call('PUT', `/storage/buckets/${id}`, {
      name: bucket.name, permissions, fileSecurity: true, enabled: bucket.enabled, maximumFileSize: bucket.maximumFileSize,
      allowedFileExtensions: bucket.allowedFileExtensions, compression: bucket.compression, encryption: bucket.encryption, antivirus: bucket.antivirus,
    }), 'atualizar bucket')
  }
} else {
  const targets = [['visitors', 'phone'], ['operators', 'is_online'], ['operators', 'last_seen']]
  const privatePhones = new Map((await call('GET', T('visitor_private'))).status === 200 ? (await listAll('visitor_private')).map((row) => [row.$id, row.phone]) : [])
  const missing = (await listAll('visitors')).filter((visitor) => visitor.phone && privatePhones.get(visitor.$id) !== visitor.phone)
  if (missing.length) {
    console.error(`Há ${missing.length} telefone(s) de convidado sem cópia em visitor_private. Rode "create" antes de apagar a coluna.`)
    process.exit(1)
  }
  for (const [table, column] of targets) {
    if (!(await columnsOf(table)).some((c) => c.key === column)) { console.log(`= ${table}.${column} já foi apagada`); continue }
    if (dry) { console.log(`- (dry) apagaria ${table}.${column}`); continue }
    must(await call('DELETE', `${T(table)}/columns/${column}`), `apagar ${table}.${column}`)
    console.log(`- coluna ${table}.${column} apagada`)
    await sleep(400)
  }
}
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído.')
