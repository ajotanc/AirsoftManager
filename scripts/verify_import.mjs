// Confere, só lendo, se o destino tem tudo o que está numa foto (snapshot.mjs): usuários (e senhas), linhas,
// relacionamentos, datas, permissões e arquivos. Não lê o Cloud.
//
//   node scripts/verify_import.mjs <pasta da foto>     destino = alvo local do .env (ou variáveis APPWRITE_*)
//
// Sai com erro se faltar usuário, tabela, linha ou arquivo, ou se algum valor/data for diferente.
// Depois da migração de estrutura é normal aparecerem colunas movidas e valores recalculados: confira a lista.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DB, describeTarget, endpoint, flags, key, project } from './lib/target.mjs'
import { client, compare, listRows, rewriteUrl } from './lib/import.mjs'

const dir = flags[0]
if (!dir || !existsSync(join(dir, 'meta.json'))) throw new Error('Informe a pasta de uma foto completa (com meta.json), criada pelo snapshot.mjs.')
const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'))
const from = read('meta.json')
const to = { endpoint, project }
const target = client({ endpoint, project, key })
const normalize = (value) => rewriteUrl(value, from, to)
let problems = 0

console.log('Foto:', from.endpoint, from.takenAt, '\nDestino:', describeTarget())

const report = (label, a, b) => {
  const { missing, extra, changed, absent } = compare(a, b, normalize)
  const bad = missing.length || Object.keys(changed).length
  if (bad) problems++
  console.log(`${bad ? '!' : ' '} ${label}: origem ${a.length}, destino ${b.length}`
    + (missing.length ? `\n    faltam ${missing.length}: ${missing.slice(0, 5).join(', ')}` : '')
    + (extra.length ? `\n    só no destino ${extra.length}` : '')
    + (Object.keys(changed).length ? `\n    diferentes (campo: itens): ${JSON.stringify(changed)}` : '')
    + (absent.length ? `\n    campos que o destino não tem: ${absent.join(', ')}` : ''))
}

// Só os campos que a importação precisa preservar (labels e preferências mudam de propósito).
const users = (list) => list.map(({ $id, $createdAt, email, name, phone, password }) => ({ $id, $createdAt, email, name, phone, password }))
report('usuários', users(read('users.json')), users(await target.list('/users', 'users')))

const targetTables = new Map((await target.list(`/tablesdb/${DB}/tables`, 'tables')).map((t) => [t.$id, t]))
for (const table of read('tables.json')) {
  if (!targetTables.has(table.$id)) {
    problems++
    console.log(`! tabela ${table.name}: não existe no destino`)
    continue
  }
  const other = targetTables.get(table.$id)
  // Estrutura: uma coluna ou índice que não veio não aparece nas linhas de uma tabela vazia.
  const shape = (list = []) => list.map(({ $createdAt, $updatedAt, error, ...item }) => ({ ...item, $id: item.key }))
  report(`colunas de ${table.name}`, shape(table.columns), shape(other.columns))
  report(`índices de ${table.name}`, shape(table.indexes), shape(other.indexes))
  report(`ajustes de ${table.name}`, [table], [other].map(({ $permissions, rowSecurity, enabled, name, $id }) => ({ $id, $permissions, rowSecurity, enabled, name })))
  report(`tabela ${table.name}`, table.rows, await listRows(target, DB, other))
}

const files = (list) => list.map(({ $id, $createdAt, $permissions, name, sizeOriginal, signature }) => ({ $id, $createdAt, $permissions, name, sizeOriginal, signature }))
const targetBuckets = new Set((await target.list('/storage/buckets', 'buckets')).map((b) => b.$id))
for (const bucket of read('buckets.json')) {
  if (!targetBuckets.has(bucket.$id)) {
    problems++
    console.log(`! bucket ${bucket.name}: não existe no destino`)
    continue
  }
  report(`arquivos de ${bucket.name}`, files(bucket.files), files(await target.list(`/storage/buckets/${bucket.$id}/files`, 'files')))
}

console.log(problems ? `\n${problems} item(ns) com diferença (marcados com !).` : '\nTudo o que está na foto está no destino.')
process.exitCode = problems ? 1 : 0
