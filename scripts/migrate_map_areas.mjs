// Áreas do mapa tático: cria a tabela `map_areas` e, se ela estiver vazia, cadastra as áreas que antes ficavam no código.
//   node scripts/migrate_map_areas.mjs [--dry] [--target cloud]
// ADITIVA e segura com o app atual no ar. Pode rodar de novo: com a tabela já preenchida nada é recriado nem sobrescrito.
import { readFileSync } from 'node:fs'
import { endpoint, project, DB, key, dry, describeTarget } from './lib/target.mjs'
import { capabilityLabel } from '../functions/General/src/capabilities.js'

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
const T = `/tablesdb/${DB}/tables/map_areas`

const exists = (await call('GET', T)).status === 200
if (exists) console.log('= tabela map_areas já existe')
else if (dry) console.log('+ (dry) criaria a tabela map_areas')
else {
  const writers = ['create', 'update', 'delete'].map((action) => `${action}("label:${capabilityLabel('map.manage')}")`)
  must(await call('POST', `/tablesdb/${DB}/tables`, { tableId: 'map_areas', name: 'Áreas do mapa', permissions: ['read("users")', ...writers], rowSecurity: false, enabled: true }), 'criar map_areas')
  console.log('+ tabela map_areas criada')
  await sleep(1500)
}
if (dry) process.exit(0)

// points e labels são JSON ([[lat,lng],...] e [{text, at}]); color é #rrggbbaa
const columns = [{ key: 'name', size: 60 }, { key: 'color', size: 16 }, { key: 'points', size: 8000 }, { key: 'labels', size: 4000 }]
const columnsNow = async () => must(await call('GET', `${T}/columns`), 'listar colunas').columns
for (const column of columns) {
  if ((await columnsNow()).some((c) => c.key === column.key)) continue
  must(await call('POST', `${T}/columns/varchar`, { ...column, required: false }), `criar map_areas.${column.key}`)
  console.log(`+ coluna map_areas.${column.key} criada`)
}
if (!(await columnsNow()).some((c) => c.key === 'z')) {
  must(await call('POST', `${T}/columns/integer`, { key: 'z', required: false }), 'criar map_areas.z')
  console.log('+ coluna map_areas.z criada')
}
for (let i = 0; i < 60 && !(await columnsNow()).every((c) => c.status === 'available'); i++) await sleep(1500)

const defaults = JSON.parse(readFileSync(new URL('../src/constants/mapAreas.json', import.meta.url), 'utf8'))
const current = must(await call('GET', `${T}/rows`), 'listar áreas').rows
if (current.length) {
  console.log('= já há áreas cadastradas: nada a fazer')
} else {
  for (const area of defaults) {
    must(await call('POST', `${T}/rows`, { rowId: area.id, data: { name: area.name, color: area.color, points: JSON.stringify(area.points), labels: JSON.stringify(area.labels), z: area.z } }), `cadastrar ${area.id}`)
    console.log(`+ área ${area.name} cadastrada`)
  }
}
