// Fecha as escritas que qualquer usuário logado podia fazer direto no banco (virar admin, marcar cobrança como paga etc.).
//   node scripts/migrate_permissions.mjs labels [--dry] [--target cloud]   grava o cargo e as capacidades de cada operador como rótulos da conta (ADITIVO, seguro com o app atual no ar)
//   node scripts/migrate_permissions.mjs lock   [--dry] [--target cloud]   troca as permissões das tabelas pelos rótulos de capacidade (QUEBRA o app antigo: rode só depois de publicar o app novo)
// As permissões leem os rótulos de CAPACIDADE (ex.: label:cEventsManage), definidos em functions/shared/capabilities.js; quais capacidades cada cargo tem fica na tabela roles.
// Pode rodar de novo: o resultado é sempre o mesmo.
import { endpoint, project, DB, key, dry, describeTarget, flags } from './lib/target.mjs'
import { CAPABILITY_KEYS, capabilityLabel, sanitizeCapabilities } from '../functions/shared/capabilities.js'

console.log('Alvo:', describeTarget())
const mode = flags.find((f) => ['labels', 'lock'].includes(f))
if (!mode) throw new Error('Use "labels" ou "lock".')

const call = async (method, path, body) => {
  const res = await fetch(`${endpoint}${path}`, { method, headers: { 'X-Appwrite-Project': project, 'X-Appwrite-Key': key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  return { status: res.status, json: await res.json().catch(() => ({})) }
}
const must = (r, what) => {
  if (r.status >= 400) throw new Error(`${what}: ${r.status} ${r.json.message ?? ''}`)
  return r.json
}
const T = (table) => `/tablesdb/${DB}/tables/${table}`
const q = (...queries) => queries.map((x) => `queries[]=${encodeURIComponent(JSON.stringify(x))}`).join('&')

if (mode === 'labels') {
  // cargo -> capacidades (a tabela roles; o Administrador travado tem todas)
  const rolesPage = await call('GET', `${T('roles')}/rows?${q({ method: 'limit', values: [200] })}`)
  if (rolesPage.status === 404 && dry) { console.log('(dry) a tabela roles ainda não existe: rode migrate_roles.mjs antes (o setup faz isso). Nada a ensaiar aqui.'); process.exit(0) }
  const roles = new Map(must(rolesPage, 'listar cargos (rode migrate_roles.mjs antes)').rows.map((row) => [row.$id, row.locked ? CAPABILITY_KEYS : sanitizeCapabilities(row.capabilities)]))
  const operators = []
  for (let offset = 0; ; offset += 100) {
    const page = must(await call('GET', `/tablesdb/${DB}/tables/operators/rows?${q({ method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`), 'listar operadores')
    operators.push(...(page.rows ?? []))
    if ((page.rows ?? []).length < 100) break
  }
  let done = 0, missing = 0
  for (const operator of operators) {
    if (!operator.role) continue
    const labels = [...(/^[a-zA-Z0-9]{1,36}$/.test(operator.role) ? [operator.role] : []), ...(roles.get(operator.role) ?? []).map(capabilityLabel)]
    if (dry) { done++; continue }
    const r = await call('PUT', `/users/${operator.$id}/labels`, { labels })
    if (r.status === 404) { missing++; continue } // operador sem conta (linha órfã)
    must(r, `rótulos de ${operator.$id}`)
    done++
  }
  console.log(`${dry ? '(dry) ' : ''}rótulos gravados: ${done} de ${operators.length} operadores${missing ? ` | sem conta: ${missing}` : ''}`)
} else {
  const label = (capability) => capabilityLabel(capability)
  const writers = (capabilities) => ['create', 'update', 'delete'].flatMap((action) => capabilities.map((capability) => `${action}("label:${label(capability)}")`))
  const changers = (capabilities) => ['update', 'delete'].flatMap((action) => capabilities.map((capability) => `${action}("label:${label(capability)}")`))
  const readers = (capabilities) => capabilities.map((capability) => `read("label:${label(capability)}")`)
  // gestão: só quem tem a capacidade escreve (rowSecurity desligado: permissão por linha não vale)
  const managed = {
    operators: ['read("users")'], // escritas só pela função (operators); a página pública do QR do equipamento usa a ação arsenal.verify
    roles: ['read("users")'], // cargos: só a função escreve (role.save / role.delete)
    map_areas: ['read("users")', ...writers(['map.manage'])], // áreas do mapa tático (migrate_map_areas.mjs cria a tabela)
    skill_ratings: ['read("users")', ...writers(['settings.manage'])], // a nota passa pela função (rating.save): uma por par, de 1 a 5
    cashflow: ['read("users")', ...writers(['finance.manage'])],
    goals: ['read("users")', ...writers(['finance.manage'])],
    settings: ['read("users")', 'read("guests")', ...writers(['settings.manage'])],
    rankings: ['read("users")', ...writers(['tournaments.manage'])],
    events: ['read("users")', 'read("guests")', ...writers(['events.manage'])],
    tournaments: ['read("users")', ...writers(['tournaments.manage'])],
    tournament_matches: ['read("users")', ...writers(['tournaments.manage'])],
    tournament_teams: ['read("users")', ...writers(['tournaments.manage'])],
    tournament_registrations: ['read("users")', ...writers(['tournaments.manage'])], // inscrição só pela função (tournament.register) ou pelo pagamento confirmado
    maintenance: ['read("users")', ...writers(['armory.manage'])],
    schedules: ['read("users")', ...writers(['schedules.manage'])], // o líder altera e finaliza pela função (schedule.update / schedule.finalize)
  }
  // do operador: a criação passa pela função (row.create), que confere o dono; só o dono (permissão da linha) e quem tem a capacidade abaixo alteram ou apagam
  const owned = {
    arsenals: ['read("users")', ...changers(['armory.manage'])],
    loadouts: ['read("users")', ...changers(['armory.manage'])],
    vehicles: ['read("users")', ...changers(['operators.manage'])],
    participations: ['read("users")', ...changers(['events.manage'])],
    visitor_participations: ['read("users")', ...changers(['events.manage'])],
    visitors: ['read("users")', ...changers(['guests.manage'])],
    carpools: ['read("users")', ...changers(['events.manage'])],
    carpool_requests: ['read("users")', ...changers(['events.manage'])],
    feedbacks: ['read("users")', ...changers(['operators.manage'])], // curtir passa pela função (feedback.like)
  }

  const apply = async (table, permissions, rowSecurity) => {
    const current = must(await call('GET', `${T(table)}`), `ler ${table}`)
    const same = JSON.stringify([...current.$permissions].sort()) === JSON.stringify([...permissions].sort()) && current.rowSecurity === rowSecurity
    console.log(`${table}: ${same ? 'já está certo' : `${current.$permissions.length} permissões -> ${permissions.length}, rowSecurity ${current.rowSecurity} -> ${rowSecurity}`}`)
    if (dry || same) return
    must(await call('PUT', T(table), { name: current.name, permissions, rowSecurity, enabled: current.enabled }), `atualizar ${table}`)
  }

  // permissão da linha: quem pode alterar/apagar (o dono da linha)
  const own = (...ids) => ids.filter(Boolean).flatMap((id) => [`update("user:${id}")`, `delete("user:${id}")`])
  const idOf = (value) => (value && typeof value === 'object' ? value.$id : value)
  const owners = {
    arsenals: { select: ['*'], ids: (row) => [idOf(row.operator)] },
    loadouts: { select: ['*'], ids: (row) => [idOf(row.operator)] },
    vehicles: { select: ['*'], ids: (row) => [idOf(row.driver)] },
    participations: { select: ['*'], ids: (row) => [idOf(row.operator)] },
    visitors: { select: ['*'], ids: (row) => [idOf(row.operator)] },
    visitor_participations: { select: ['*', 'guest.*'], ids: (row) => [idOf(row.guest?.operator)] },
    carpools: { select: ['*', 'vehicle.*'], ids: (row) => [idOf(row.vehicle?.driver)] },
    carpool_requests: { select: ['*'], ids: (row) => [idOf(row.requester)] }, // o motorista responde pela função (carpool.respond)
    feedbacks: { select: ['*'], ids: (row) => [idOf(row.operator)] },
  }
  const backfill = async (table) => {
    const { select, ids } = owners[table]
    const rows = []
    for (let offset = 0; ; offset += 100) {
      const page = must(await call('GET', `${T(table)}/rows?${q({ method: 'select', values: select }, { method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`), `listar ${table}`)
      rows.push(...(page.rows ?? []))
      if ((page.rows ?? []).length < 100) break
    }
    let changed = 0
    for (const row of rows) {
      const wanted = own(...ids(row))
      const current = row.$permissions ?? []
      // só mexe em linha aberta a todos ("users"); linhas que já são de um dono ficam como estão
      if (!current.some((permission) => permission.includes('("users")')) && !(current.length === 0 && wanted.length)) continue
      if (wanted.length === 0) { console.log(`  ! ${table}/${row.$id}: dono não encontrado, fica como está`); continue }
      changed++
      if (!dry) must(await call('PATCH', `${T(table)}/rows/${row.$id}`, { permissions: wanted }), `permissão de ${table}/${row.$id}`)
    }
    console.log(`  ${table}: ${dry ? '(dry) ' : ''}${changed} linha(s) agora só do dono`)
  }

  for (const [table, permissions] of Object.entries(managed)) await apply(table, permissions, false)
  // leitura só do dono (permissão da linha, dada por payment.create / monthly / migrate_audit2.mjs create) e do financeiro
  await apply('payments', [...readers(['finance.manage']), ...writers(['finance.manage'])], true)
  await apply('benefits', readers(['finance.manage']), true) // a linha é lida também pelo operador dono; escrita só pela função (benefit.save / benefit.delete)
  await apply('operator_private', readers(['operators.personal_data']), true) // a ficha médica do evento sai pela ação event.health
  await apply('visitor_private', [...readers(['guests.manage']), ...changers(['guests.manage'])], true) // telefone de convidado
  // primeiro as linhas, depois a tabela: assim ninguém fica sem acesso no meio do caminho
  for (const table of Object.keys(owned)) await backfill(table)
  for (const [table, permissions] of Object.entries(owned)) await apply(table, permissions, true)
}
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído.')
