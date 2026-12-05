// Sessão de teste SEM e-mail: cria um usuário de teste pelo Appwrite (chave de API do .env), abre a sessão dele
// e apaga tudo no fim. Mesmo padrão do Prismio. Serve para os testes E2E das telas logadas.
//
//   node scripts/dev-session.mjs create [--role operator|admin|...] [--incomplete]   cria usuário + operador (perfil, arsenal e loadout completos) e imprime {userId, email, cookies}
//   node scripts/dev-session.mjs cleanup <userId>                                    apaga arsenal, loadout, operador e usuário
//   node scripts/dev-session.mjs sweep                                               apaga sobras dos testes (linhas cujo texto começa com [E2E])
//
// No navegador: localStorage.setItem('cookieFallback', '<cookies>'); location.reload()
// Segurança: precisa de APPWRITE_API_KEY (só no .env, nunca no Git). E-mails são @example.invalid; apague sempre no fim.
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { CAPABILITY_KEYS, capabilityLabel, sanitizeCapabilities } from '../functions/shared/capabilities.js'

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => l.trim()).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
)
const { VITE_APPWRITE_ENDPOINT: endpoint, VITE_APPWRITE_PROJECT_ID: project, VITE_APPWRITE_DATABASE_ID: DB, VITE_APPWRITE_BUCKET_ID: BUCKET, APPWRITE_API_KEY: key } = env
if (!endpoint || !project || !DB || !key) throw new Error('Faltam variáveis no .env (endpoint, projeto, banco, chave de API).')

const call = async (method, path, body, headers = {}) => {
  // rede instável: tenta até 3 vezes antes de falhar (evita deixar usuário de teste para trás)
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${endpoint}${path}`, { method, headers: { 'X-Appwrite-Project': project, 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined })
      return { status: res.status, json: await res.json().catch(() => ({})), cookies: res.headers.get('x-fallback-cookies') }
    } catch (error) {
      if (attempt === 3) throw error
      await new Promise((r) => setTimeout(r, 1000 * attempt))
    }
  }
}
const admin = (method, path, body) => call(method, path, body, { 'X-Appwrite-Key': key })
const must = (r) => {
  if (r.status >= 400) throw new Error(`${r.status} ${r.json.message ?? ''}`)
  return r
}

const cleanupUser = async (userId) => {
  // arsenal, loadout e provas da escola usam setNull na relação: apagar o operador deixaria linhas órfãs, então apaga antes
  const owned = [
    ['arsenals', 'operator'], ['loadouts', 'operator'], ['school_answers', 'operator'], ['participations', 'operator'],
    ['feedbacks', 'operator'], ['carpool_requests', 'requester'], ['payments', 'operator'], ['tournament_registrations', 'operator'],
    ['visitors', 'operator'], ['skill_ratings', 'voter'], ['school_exams', 'operator'],
  ]
  // caronas dependem do veículo do usuário: apaga as caronas (e os pedidos delas) antes dos veículos
  const vehicles = await admin('GET', `/tablesdb/${DB}/tables/vehicles/rows?queries[]=${encodeURIComponent(JSON.stringify({ method: 'equal', attribute: 'driver', values: [userId] }))}`)
  for (const vehicle of vehicles.json.rows ?? []) {
    const carpools = await admin('GET', `/tablesdb/${DB}/tables/carpools/rows?queries[]=${encodeURIComponent(JSON.stringify({ method: 'equal', attribute: 'vehicle', values: [vehicle.$id] }))}`)
    for (const carpool of carpools.json.rows ?? []) {
      const requests = await admin('GET', `/tablesdb/${DB}/tables/carpool_requests/rows?queries[]=${encodeURIComponent(JSON.stringify({ method: 'equal', attribute: 'carpool', values: [carpool.$id] }))}`)
      for (const request of requests.json.rows ?? []) await admin('DELETE', `/tablesdb/${DB}/tables/carpool_requests/rows/${request.$id}`)
      await admin('DELETE', `/tablesdb/${DB}/tables/carpools/rows/${carpool.$id}`)
    }
    await admin('DELETE', `/tablesdb/${DB}/tables/vehicles/rows/${vehicle.$id}`)
  }
  for (const [table, attribute] of owned) {
    const q = encodeURIComponent(JSON.stringify({ method: 'equal', attribute, values: [userId] }))
    const list = await admin('GET', `/tablesdb/${DB}/tables/${table}/rows?queries[]=${q}`)
    for (const row of list.json.rows ?? []) {
      await admin('DELETE', `/tablesdb/${DB}/tables/${table}/rows/${row.$id}`)
      if (table === 'visitors') await admin('DELETE', `/tablesdb/${DB}/tables/visitor_private/rows/${row.$id}`) // telefone do convidado
    }
  }
  await admin('DELETE', `/tablesdb/${DB}/tables/operator_private/rows/${userId}`)
  await admin('DELETE', `/tablesdb/${DB}/tables/operator_progress/rows/${userId}`)
  await admin('DELETE', `/tablesdb/${DB}/tables/operator_presence/rows/${userId}`)
  await admin('DELETE', `/tablesdb/${DB}/tables/operators/rows/${userId}`)
  if (BUCKET) await admin('DELETE', `/storage/buckets/${BUCKET}/files/avatar-${userId}`) // foto de perfil enviada pelo teste (404 se não houver)
  await admin('DELETE', `/users/${userId}`)
}

const [cmd, ...args] = process.argv.slice(2)

if (cmd === 'create') {
  const role = args.includes('--role') ? args[args.indexOf('--role') + 1] : 'operator'
  const email = `dev-${randomBytes(4).toString('hex')}@example.invalid`
  const password = `${randomBytes(12).toString('base64')}aA1!`
  const user = must(await admin('POST', '/users', { userId: 'unique()', email, password, name: 'Teste Dev' })).json
  must(await admin('PATCH', `/users/${user.$id}/verification`, { emailVerification: true })) // o guard do router exige e-mail verificado
  const token = must(await admin('POST', `/users/${user.$id}/tokens`, {})).json
  const session = must(await call('POST', '/account/sessions/token', { userId: user.$id, secret: token.secret }))
  const incomplete = args.includes('--incomplete')
  const own = [`read("user:${user.$id}")`, `update("user:${user.$id}")`, `delete("user:${user.$id}")`]
  // rascunho do register() em src/stores/auth.ts; completo = passa em operatorSchema, para o guard do router liberar todas as telas
  const complete = incomplete ? {} : {
    identity: '52998224725', general_registration: '1234567', birth_date: '1990-01-15T00:00:00.000Z', blood_type: 'O+', mother_name: 'Maria Teste',
    phone: '71999999999', cep: '40000000', address: 'Rua Teste', address_number: '1', neighborhood: 'Centro', city: 'Salvador', state: 'BA',
    emergency_contact: 'Contato Teste', emergency_contact_phone: '71988888888', category: 1, shirt_size: 'M', availability: 'both',
    terms_accepted: true, terms_accepted_at: new Date().toISOString(),
  }
  // CPF, saúde e endereço ficam em operator_private (como no app); o resto, em operators
  const PRIVATE = ['identity', 'general_registration', 'blood_type', 'mother_name', 'father_name', 'cep', 'address', 'address_number', 'neighborhood', 'city', 'state', 'emergency_contact', 'emergency_contact_phone']
  const open = Object.fromEntries(Object.entries(complete).filter(([name]) => !PRIVATE.includes(name)))
  const secret = Object.fromEntries(Object.entries(complete).filter(([name]) => PRIVATE.includes(name)))
  if (Object.keys(secret).length) must(await admin('POST', `/tablesdb/${DB}/tables/operator_private/rows`, { rowId: user.$id, data: secret, permissions: [`read("user:${user.$id}")`] }))
  must(await admin('POST', `/tablesdb/${DB}/tables/operators/rows`, {
    rowId: user.$id,
    data: { name: 'Teste Dev', codename: 'Teste', role, status: true, avatar: '', rating: 0, arsenal: [], loadout: [], featured_badges: [], birth_date: null, ...open },
    permissions: own,
  }))
  // o cargo vira rótulos da conta: o próprio cargo e uma por capacidade (as permissões das tabelas leem os rótulos de capacidade)
  const roleRow = (await admin('GET', `/tablesdb/${DB}/tables/roles/rows/${role}`)).json
  const capabilities = roleRow.locked ? CAPABILITY_KEYS : sanitizeCapabilities(roleRow.capabilities)
  must(await admin('PUT', `/users/${user.$id}/labels`, { labels: [...(/^[a-zA-Z0-9]{1,36}$/.test(role) ? [role] : []), ...capabilities.map(capabilityLabel)] }))
  if (!incomplete) {
    must(await admin('POST', `/tablesdb/${DB}/tables/arsenals/rows`, {
      rowId: 'unique()', data: { name: 'Réplica de teste', type: 1, fps: 350, category: 1, is_favorite: true, is_secondary: false, operator: user.$id }, permissions: own,
    }))
    must(await admin('POST', `/tablesdb/${DB}/tables/loadouts/rows`, {
      rowId: 'unique()', data: { type_uniform: 0, combat_shirt: true, tactical_pants: true, combat_boot: true, gloves: true, operator: user.$id }, permissions: own,
    }))
  }
  console.log(JSON.stringify({ userId: user.$id, email, password, cookies: session.cookies }))
} else if (cmd === 'cleanup') {
  const [userId] = args
  await cleanupUser(userId)
  console.log('apagado', userId)
} else if (cmd === 'seed-operators') {
  // operadores extras só como linhas (sem login), para telas que exigem vários operadores (ex.: cronograma pede 5)
  const count = Number(args[0] ?? 5)
  for (let i = 1; i <= count; i++) {
    must(await admin('POST', `/tablesdb/${DB}/tables/operators/rows`, {
      rowId: 'unique()', data: { name: `[E2E] Operador ${i}`, codename: `E2E${i}`, role: 'operator', status: true, avatar: '', rating: 0, arsenal: [], loadout: [], featured_badges: [] },
    }))
  }
  console.log('operadores extras criados:', count)
} else if (cmd === 'seed-event') {
  // uso: seed-event <adminId> <operatorId>. Evento de hoje (00:00-23:59) já em andamento, para testar check-in, convidado, carona e finalização.
  const [adminId, operatorId] = args
  const tag = `[E2E] Missao ${randomBytes(3).toString('hex')}`
  const event = must(await admin('POST', `/tablesdb/${DB}/tables/events/rows`, {
    rowId: 'unique()',
    data: {
      title: tag, types: [1], date: new Date().toISOString(), startTime: '00:00', endTime: '23:59', location: 'Arena E2E',
      location_url: 'https://maps.app.goo.gl/e2e', location_coords: '-12.8904,-38.3188', description: 'Evento criado pelos testes E2E.',
      minimum_effective: 99, is_finished: false, allow_visitors: true, list_open: false, rule: 'RESCOM', thumbnail: '',
      reference: `${String(new Date().getMonth() + 1).padStart(2, '0')}/${new Date().getFullYear()}`,
    },
    permissions: [],
  })).json
  for (const id of [adminId, operatorId]) {
    must(await admin('POST', `/tablesdb/${DB}/tables/participations/rows`, { rowId: 'unique()', data: { event: event.$id, operator: id, status: true, checked_in: false }, permissions: [] }))
  }
  const guest = must(await admin('POST', `/tablesdb/${DB}/tables/visitors/rows`, {
    rowId: 'unique()', data: { name: '[E2E] Convidado', codename: 'Conv E2E', team: 'Independente', status: true, operator: adminId }, permissions: [],
  })).json
  must(await admin('POST', `/tablesdb/${DB}/tables/visitor_private/rows`, { rowId: guest.$id, data: { phone: '71999990000' }, permissions: [] }))
  const vehicle = must(await admin('POST', `/tablesdb/${DB}/tables/vehicles/rows`, {
    rowId: 'unique()', data: { type: 'car', brand: 'Marca', model: '[E2E] Carro', color: '000000', total_seats: 4, driver: operatorId }, permissions: [],
  })).json
  console.log(JSON.stringify({ eventId: event.$id, title: tag, guestId: guest.$id, vehicleId: vehicle.$id }))
} else if (cmd === 'seed-tournament') {
  // uso: seed-tournament <adminId>. Torneio 1x1 gratuito e aberto com o admin e 2 operadores extras já inscritos (faltam 1 para fechar 4).
  const [adminId] = args
  const extras = await admin('GET', `/tablesdb/${DB}/tables/operators/rows?queries[]=${encodeURIComponent(JSON.stringify({ method: 'startsWith', attribute: 'name', values: ['[E2E] Operador'] }))}`)
  const ids = [adminId, ...(extras.json.rows ?? []).slice(0, 2).map((row) => row.$id)]
  const tournament = must(await admin('POST', `/tablesdb/${DB}/tables/tournaments/rows`, {
    rowId: 'unique()',
    data: { name: `[E2E] Torneio ${randomBytes(3).toString('hex')}`, description: 'Torneio criado pelos testes E2E.', status: 'open', date: new Date().toISOString(), mode: 1, type: 'knockout', allowed_class: 'all', is_paid: false, price: 0, awards: [] },
    permissions: [],
  })).json
  for (const id of ids) {
    must(await admin('POST', `/tablesdb/${DB}/tables/tournament_registrations/rows`, { rowId: 'unique()', data: { tournament: tournament.$id, operator: id, status: 'confirmed' }, permissions: [] }))
  }
  console.log(JSON.stringify({ tournamentId: tournament.$id, name: tournament.name }))
} else if (cmd === 'seed-schedule') {
  // uso: seed-schedule <operatorId> [dias]. Cronograma agendado em que o operador é o líder; dias = deslocamento da data (0 = hoje).
  const [operatorId, days = '0'] = args
  const date = new Date(Date.now() + Number(days) * 86400000)
  const schedule = must(await admin('POST', `/tablesdb/${DB}/tables/schedules/rows`, {
    rowId: 'unique()',
    data: { type: 'training', status: 'scheduled', description: `[E2E] Pauta ${randomBytes(3).toString('hex')}`, date: date.toISOString(), operators: [operatorId], leader: operatorId, attended: [] },
    permissions: [],
  })).json
  console.log(JSON.stringify({ scheduleId: schedule.$id, description: schedule.description }))
} else if (cmd === 'seed-school-pass') {
  // uso: seed-school-pass <operatorId>. Aprovação (100%) nos três módulos no semestre atual, gravada como a função school grava.
  const [operatorId] = args
  const semester = (() => { const m = new Date(Date.now() - 3 * 3600000); const month = m.getUTCMonth(); const rec = month === 0 || month === 6; const n = rec ? (month === 0 ? 2 : 1) : month >= 6 ? 2 : 1; return `${rec && month === 0 ? m.getUTCFullYear() - 1 : m.getUTCFullYear()}.${n}` })()
  for (const category of ['fta', 'sar', 'rescom']) {
    must(await admin('POST', `/tablesdb/${DB}/tables/school_answers/rows`, {
      rowId: 'unique()',
      data: { category, answers: [], attempt_number: 1, operator: operatorId, questions: [], completed_at: new Date().toISOString(), correct: 10, score: 10, percentage: 100, passed: true, keys: [], semester, exam: 'seed' },
      permissions: [],
    }))
  }
  console.log('aprovado nos 3 módulos:', operatorId)
} else if (cmd === 'sweep') {
  // tabela -> campo de texto que os testes E2E prefixam com [E2E]
  const tagged = { visitors: 'name', goals: 'title', events: 'title', tournaments: 'name', cashflow: 'description', vehicles: 'model', arsenals: 'name', schedules: 'description', payments: 'description', maintenance: 'technical_report', notifications: 'body', operators: 'name' }
  let total = 0
  const events = await admin('GET', `/tablesdb/${DB}/tables/events/rows?queries[]=${encodeURIComponent(JSON.stringify({ method: 'startsWith', attribute: 'title', values: ['[E2E]'] }))}`)
  for (const event of events.json.rows ?? []) {
    for (const table of ['participations', 'visitor_participations', 'feedbacks', 'carpools']) {
      const q = encodeURIComponent(JSON.stringify({ method: 'equal', attribute: 'event', values: [event.$id] }))
      const list = await admin('GET', `/tablesdb/${DB}/tables/${table}/rows?queries[]=${q}`)
      for (const row of list.json.rows ?? []) { await admin('DELETE', `/tablesdb/${DB}/tables/${table}/rows/${row.$id}`); total++ }
    }
  }
  const tournaments = await admin('GET', `/tablesdb/${DB}/tables/tournaments/rows?queries[]=${encodeURIComponent(JSON.stringify({ method: 'startsWith', attribute: 'name', values: ['[E2E]'] }))}`)
  for (const tournament of tournaments.json.rows ?? []) {
    for (const table of ['rankings', 'tournament_matches', 'tournament_teams', 'tournament_registrations']) {
      const q = encodeURIComponent(JSON.stringify({ method: 'equal', attribute: 'tournament', values: [tournament.$id] }))
      const list = await admin('GET', `/tablesdb/${DB}/tables/${table}/rows?queries[]=${q}`)
      for (const row of list.json.rows ?? []) { await admin('DELETE', `/tablesdb/${DB}/tables/${table}/rows/${row.$id}`); total++ }
    }
  }
  for (const [table, attribute] of Object.entries(tagged)) {
    if (table === 'operators') continue // tratado abaixo, com a limpeza completa de cada operador
    const q = encodeURIComponent(JSON.stringify({ method: 'startsWith', attribute, values: ['[E2E]'] }))
    const list = await admin('GET', `/tablesdb/${DB}/tables/${table}/rows?queries[]=${q}`)
    for (const row of list.json.rows ?? []) { await admin('DELETE', `/tablesdb/${DB}/tables/${table}/rows/${row.$id}`); total++ }
  }
  const extras = await admin('GET', `/tablesdb/${DB}/tables/operators/rows?queries[]=${encodeURIComponent(JSON.stringify({ method: 'startsWith', attribute: 'name', values: ['[E2E]'] }))}`)
  for (const row of extras.json.rows ?? []) { await cleanupUser(row.$id); total++ }
  const registered = await admin('GET', `/users?search=${encodeURIComponent('e2e-register-')}`)
  for (const user of registered.json.users ?? []) {
    if (!user.email.startsWith('e2e-register-') || !user.email.endsWith('@example.invalid')) continue
    await cleanupUser(user.$id)
    total++
  }
  console.log('sobras apagadas:', total)
} else {
  console.error('uso: create [--role ...] [--incomplete] | cleanup <userId> | seed-operators [n] | seed-event <adminId> <operatorId> | seed-tournament <adminId> | seed-schedule <operatorId> [dias] | seed-school-pass <operatorId> | sweep')
  process.exit(1)
}
