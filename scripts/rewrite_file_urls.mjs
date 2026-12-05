// Depois de importar do Cloud (ou do desenvolvimento, com --from-local), troca nos registros os links de arquivo
// (endpoint e projeto da origem) pelos do destino.
//
//   node scripts/rewrite_file_urls.mjs --dry     ensaio: só conta
//   node scripts/rewrite_file_urls.mjs --yes     grava no destino (alvo local do .env ou variáveis APPWRITE_*)
//
// Nunca grava na origem. Pode rodar mais de uma vez.
import { DB, describeTarget, dry, endpoint, fileEnv, flags, key, project } from './lib/target.mjs'
import { client, rewriteRow } from './lib/import.mjs'

const from = flags.includes('--from-local')
  ? { endpoint: fileEnv.VITE_APPWRITE_ENDPOINT, project: fileEnv.VITE_APPWRITE_PROJECT_ID }
  : { endpoint: fileEnv.VITE_CLOUD_ENDPOINT, project: fileEnv.VITE_CLOUD_PORJECT_ID }
const to = { endpoint, project }

console.log('Alvo:', describeTarget())
if (new URL(endpoint).host === new URL(from.endpoint).host) throw new Error('O destino é a própria origem: nada foi alterado.')
if (!dry && !flags.includes('--yes')) throw new Error('Use --dry para ensaiar ou --yes para gravar neste alvo.')

const target = client({ endpoint, project, key })
let total = 0
for (const table of await target.list(`/tablesdb/${DB}/tables`, 'tables')) {
  let count = 0
  for (const row of await target.list(`/tablesdb/${DB}/tables/${table.$id}/rows`, 'rows')) {
    const data = rewriteRow(row, from, to)
    if (!Object.keys(data).length) continue
    if (!dry) await target.call(`/tablesdb/${DB}/tables/${table.$id}/rows/${row.$id}`, 'PATCH', { data })
    count++
  }
  if (count) console.log(`  ${table.name}: ${count} linha(s)`)
  total += count
}
console.log(`${dry ? 'Seriam alteradas' : 'Alteradas'} ${total} linha(s).`)
