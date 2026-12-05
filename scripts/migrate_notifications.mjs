// Notificações: cria `notifications` (o sino do painel) e `push_subscriptions` (aparelhos que aceitaram o push).
//   node scripts/migrate_notifications.mjs [--dry] [--target cloud]
// ADITIVA e segura com o app atual no ar. Pode rodar de novo: o que já existe é mantido.
// Sem permissão de tabela: as linhas nascem pelas funções; cada um lê, marca e apaga só as próprias notificações
// (permissão da linha) e as inscrições nunca são lidas pelo app.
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

const TABLES = [
  { id: 'notifications', name: 'Notificações', columns: [['varchar', { key: 'title', size: 80 }], ['varchar', { key: 'body', size: 500 }], ['varchar', { key: 'url', size: 200 }], ['boolean', { key: 'read', default: false }]] },
  { id: 'push_subscriptions', name: 'Aparelhos com notificação', columns: [['varchar', { key: 'endpoint', size: 1000 }], ['varchar', { key: 'p256dh', size: 150 }], ['varchar', { key: 'auth', size: 50 }]] },
]

for (const table of TABLES) {
  const T = `/tablesdb/${DB}/tables/${table.id}`
  if ((await call('GET', T)).status === 200) console.log(`= tabela ${table.id} já existe`)
  else if (dry) { console.log(`+ (dry) criaria a tabela ${table.id}`); continue }
  else {
    must(await call('POST', `/tablesdb/${DB}/tables`, { tableId: table.id, name: table.name, permissions: [], rowSecurity: true, enabled: true }), `criar ${table.id}`)
    console.log(`+ tabela ${table.id} criada`)
    await sleep(1500)
  }
  const columnsNow = async () => must(await call('GET', `${T}/columns`), 'listar colunas').columns
  const relationship = ['relationship', { key: 'operator', relatedTableId: 'operators', type: 'manyToOne', twoWay: false, onDelete: 'cascade' }]
  for (const [kind, column] of [...table.columns, relationship]) {
    if ((await columnsNow()).some((c) => c.key === column.key)) continue
    if (dry) { console.log(`+ (dry) criaria ${table.id}.${column.key}`); continue }
    must(await call('POST', `${T}/columns/${kind}`, kind === 'relationship' ? column : { ...column, required: false }), `criar ${table.id}.${column.key}`)
    console.log(`+ coluna ${table.id}.${column.key} criada`)
  }
  for (let i = 0; i < 60 && !(await columnsNow()).every((c) => c.status === 'available'); i++) await sleep(1500)
}
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído.')
