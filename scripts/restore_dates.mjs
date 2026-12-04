// A importação do Console grava a data da migração em $createdAt/$updatedAt. Este script devolve às linhas as datas da foto.
// Rode por último (qualquer alteração depois muda o $updatedAt). Usuários e arquivos não têm API para isso.
//
//   node scripts/restore_dates.mjs <pasta da foto> --dry     ensaio: só conta
//   node scripts/restore_dates.mjs <pasta da foto> --yes     grava no destino (alvo local do .env ou variáveis APPWRITE_*)
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DB, describeTarget, dry, endpoint, fileEnv, flags, key, project } from './lib/target.mjs'
import { client, listRows } from './lib/import.mjs'

console.log('Alvo:', describeTarget())
if (new URL(endpoint).host === new URL(fileEnv.VITE_CLOUD_ENDPOINT).host) throw new Error('O destino é o próprio Cloud: nada foi alterado.')
if (!dry && !flags.includes('--yes')) throw new Error('Use --dry para ensaiar ou --yes para gravar neste alvo.')

const tables = JSON.parse(readFileSync(join(flags[0], 'tables.json'), 'utf8'))
const target = client({ endpoint, project, key })
const existing = new Map((await target.list(`/tablesdb/${DB}/tables`, 'tables')).map((t) => [t.$id, t]))
const same = (a, b) => Date.parse(a) === Date.parse(b)
let total = 0
for (const table of tables) {
  if (!existing.has(table.$id)) continue
  const current = new Map((await listRows(target, DB, existing.get(table.$id))).map((r) => [r.$id, r]))
  let count = 0
  for (const { $id, $createdAt, $updatedAt } of table.rows) {
    const row = current.get($id)
    if (!row || (same(row.$createdAt, $createdAt) && same(row.$updatedAt, $updatedAt))) continue
    if (!dry) {
      const saved = await target.call(`/tablesdb/${DB}/tables/${table.$id}/rows/${$id}`, 'PATCH', { data: { $createdAt, $updatedAt } })
      // O servidor pode ignorar as datas sem dar erro: melhor parar na primeira.
      if (!same(saved.$createdAt, $createdAt)) throw new Error(`O destino não aceitou a data em ${table.name}/${$id}.`)
    }
    count++
  }
  if (count) console.log(`  ${table.name}: ${count} linha(s)`)
  total += count
}
console.log(`${dry ? 'Seriam restauradas' : 'Restauradas'} ${total} linha(s).`)
