// Benefícios de mensalidade (Financeiro > Benefícios): cria `benefits` e a relação `payments.benefit` (dupla: benefits.payments).
//   node scripts/migrate_benefits.mjs [--dry] [--target cloud]
// ADITIVA e segura com o app atual no ar. Pode rodar de novo: o que já existe é mantido.
// Leitura: quem tem `finance.manage` e o operador dono do benefício (permissão da linha). Escrita: só a função finance (benefit.save / benefit.delete).
// Excluir um benefício NÃO apaga cobranças: `payments.benefit` usa setNull (a cobrança é o comprovante e guarda o texto "Isento"/"Bônus 50%").
import { endpoint, project, DB, key, dry, describeTarget } from './lib/target.mjs'
import { capabilityLabel } from '../functions/shared/capabilities.js'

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
const columnsNow = async (table) => must(await call('GET', `${T(table)}/columns`), `listar colunas de ${table}`).columns
const waitColumns = async (table) => { for (let i = 0; i < 60 && !(await columnsNow(table)).every((c) => c.status === 'available'); i++) await sleep(1500) }

// 1) tabela (rowSecurity ligado: a linha é lida também pelo operador dono)
const permissions = [`read("label:${capabilityLabel('finance.manage')}")`]
if ((await call('GET', T('benefits'))).status === 200) console.log('= tabela benefits já existe')
else if (dry) console.log('+ (dry) criaria a tabela benefits')
else {
  must(await call('POST', `/tablesdb/${DB}/tables`, { tableId: 'benefits', name: 'Benefícios', permissions, rowSecurity: true, enabled: true }), 'criar benefits')
  console.log('+ tabela benefits criada')
  await sleep(1500)
}

// 2) colunas: percentual (double), recorrente, mês ("MM/AAAA", vazio quando recorrente), motivo e o operador (apaga junto com ele)
const columns = [
  ['float', { key: 'percent', required: false, min: 1, max: 100 }], // na API /columns/float cria double
  ['boolean', { key: 'recurring', required: false, default: false }],
  ['varchar', { key: 'reference', size: 7, required: false }],
  ['varchar', { key: 'reason', size: 255, required: false }],
  ['relationship', { key: 'operator', relatedTableId: 'operators', type: 'manyToOne', twoWay: false, onDelete: 'cascade' }],
]
const have = async (table) => (dry && (await call('GET', T(table))).status !== 200 ? [] : await columnsNow(table))
for (const [kind, column] of columns) {
  if ((await have('benefits')).some((c) => c.key === column.key)) continue
  if (dry) { console.log(`+ (dry) criaria benefits.${column.key}`); continue }
  must(await call('POST', `${T('benefits')}/columns/${kind}`, column), `criar benefits.${column.key}`)
  console.log(`+ coluna benefits.${column.key} criada`)
}
if (!dry) await waitColumns('benefits')

// 3) payments.benefit <-> benefits.payments (muitos pagamentos para um benefício; apagar o benefício só solta o vínculo)
if ((await have('payments')).some((c) => c.key === 'benefit')) console.log('= payments.benefit já existe')
else if (dry) console.log('+ (dry) criaria payments.benefit (twoWay: benefits.payments, setNull)')
else {
  must(await call('POST', `${T('payments')}/columns/relationship`, { key: 'benefit', relatedTableId: 'benefits', type: 'manyToOne', twoWay: true, twoWayKey: 'payments', onDelete: 'setNull' }), 'criar payments.benefit')
  console.log('+ relação payments.benefit criada')
  await waitColumns('payments')
}
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído.')
