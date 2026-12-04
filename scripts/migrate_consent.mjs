// Aceite dos Termos de Uso e da Política de Privacidade no cadastro: colunas em operators.
//   node scripts/migrate_consent.mjs [--dry] [--target cloud]
// ADITIVA e segura com o app atual no ar. Pode rodar de novo: o que já existe é pulado.
import { endpoint, project, DB, key, dry, describeTarget } from './lib/target.mjs'

console.log('Alvo:', describeTarget())

const call = async (method, path, body) => {
  const res = await fetch(`${endpoint}${path}`, { method, headers: { 'X-Appwrite-Project': project, 'X-Appwrite-Key': key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  return { status: res.status, json: await res.json().catch(() => ({})) }
}
const T = `/tablesdb/${DB}/tables/operators`

const columns = (await call('GET', `${T}/columns?queries[]=%7B%22method%22%3A%22limit%22%2C%22values%22%3A%5B500%5D%7D`)).json.columns ?? []
const wanted = [
  { type: 'datetime', body: { key: 'consent_accepted_at', required: false } },
  { type: 'string', body: { key: 'consent_version', size: 16, required: false } },
]

for (const { type, body } of wanted) {
  if (columns.some((c) => c.key === body.key)) { console.log(`= operators.${body.key} já existe`); continue }
  if (dry) { console.log(`+ (dry) criaria operators.${body.key}`); continue }
  // texto: tipo novo ("varchar") primeiro; "string" só se o servidor for antigo e recusar
  const kinds = type === 'string' ? ['varchar', 'string'] : [type]
  let created
  for (const kind of kinds) {
    created = await call('POST', `${T}/columns/${kind}`, body)
    if (created.status < 400 || ![400, 404, 405].includes(created.status)) break
  }
  if (created.status >= 400) throw new Error(`criar operators.${body.key}: ${created.status} ${created.json.message ?? ''}`)
  console.log(`+ coluna operators.${body.key} criada`)
}
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído.')
