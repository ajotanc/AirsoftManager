// Foto completa de um projeto, só lendo: usuários (com hash de senha), tabelas, linhas e os arquivos em si.
// Serve de backup e de referência para o verify_import.mjs, para o Cloud ser lido uma vez só.
//
//   node scripts/snapshot.mjs --target cloud     fotografa o Cloud (gasta leituras e banda do plano)
//   node scripts/snapshot.mjs                    fotografa o alvo local do .env
//
// Salva fora do repositório, em ../AirsoftManager-snapshots/<alvo>-<data>. Contém dados pessoais: guarde com cuidado.
// Se falhar no meio, rode de novo no mesmo dia: os arquivos já baixados não são baixados outra vez.
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DB, describeTarget, endpoint, key, project, targetName } from './lib/target.mjs'
import { client, listRows } from './lib/import.mjs'

const api = client({ endpoint, project, key })
const date = new Date().toLocaleDateString('sv-SE')
const dir = fileURLToPath(new URL(`../../AirsoftManager-snapshots/${targetName}-${date}/`, import.meta.url))
const save = (name, data) => writeFileSync(join(dir, name), JSON.stringify(data, null, 1))

console.log('Origem (só leitura):', describeTarget())
mkdirSync(join(dir, 'files'), { recursive: true })
rmSync(join(dir, 'meta.json'), { force: true }) // só existe quando a foto está completa

const users = await api.list('/users', 'users')
save('users.json', users)
console.log(`usuários: ${users.length}`)

const tables = await api.list(`/tablesdb/${DB}/tables`, 'tables')
for (const table of tables) {
  table.rows = await listRows(api, DB, table)
  console.log(`tabela ${table.name}: ${table.rows.length}`)
}
save('tables.json', tables)

const buckets = await api.list('/storage/buckets', 'buckets')
for (const bucket of buckets) {
  bucket.files = await api.list(`/storage/buckets/${bucket.$id}/files`, 'files')
  mkdirSync(join(dir, 'files', bucket.$id), { recursive: true })
  for (const file of bucket.files) {
    const path = join(dir, 'files', bucket.$id, file.$id)
    if (existsSync(path) && statSync(path).size === file.sizeOriginal) continue
    const bytes = await api.download(`/storage/buckets/${bucket.$id}/files/${file.$id}/download`)
    if (bytes.length !== file.sizeOriginal) throw new Error(`Arquivo ${file.$id} veio com ${bytes.length} bytes, esperado ${file.sizeOriginal}.`)
    writeFileSync(path, bytes)
  }
  console.log(`arquivos de ${bucket.name}: ${bucket.files.length}`)
}
save('buckets.json', buckets)

save('meta.json', { endpoint, project, database: DB, takenAt: new Date().toISOString() })
console.log('\nFoto completa em', dir)
