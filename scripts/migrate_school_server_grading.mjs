// Migração da escola para correção no servidor (função "General").
//
//   node scripts/migrate_school_server_grading.mjs phase1 [--dry] [--target cloud]   ADITIVA e segura com o app atual no ar:
//        cria school_answer_keys (gabarito, só o servidor lê) e school_exams (provas abertas), adiciona as colunas
//        de nota em school_answers, copia o gabarito e recalcula as provas já feitas.
//   node scripts/migrate_school_server_grading.mjs phase2           SÓ depois de publicar o app novo e a função:
//        remove school_questions.correct_option e tira dos usuários a escrita em school_answers/school_questions.
//
// Usa a chave de API do .env (APPWRITE_API_KEY, nunca no Git). Pode rodar de novo: o que já existe é pulado.
import { endpoint, project, DB, key, dry, describeTarget } from './lib/target.mjs'
import { getSemesterInfo } from '../functions/General/src/school-rules.js'

const [phase] = process.argv.slice(2).filter((arg) => !arg.startsWith('--') && !['local', 'cloud'].includes(arg))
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
const q = (...queries) => queries.map((x) => `queries[]=${encodeURIComponent(JSON.stringify(x))}`).join('&')

const listAll = async (table, ...queries) => {
  const rows = []
  for (let offset = 0; ; offset += 100) {
    const page = must(await call('GET', `${T(table)}/rows?${q(...queries, { method: 'limit', values: [100] }, { method: 'offset', values: [offset] })}`), `listar ${table}`)
    rows.push(...(page.rows ?? []))
    if ((page.rows ?? []).length < 100) return rows
  }
}

const ensureTable = async (id, name) => {
  const exists = await call('GET', T(id))
  if (exists.status === 200) return console.log(`= tabela ${id} já existe`)
  if (dry) return console.log(`+ (dry) criaria a tabela ${id}`)
  // sem permissões: só o servidor (chave de API) lê e escreve
  must(await call('POST', `/tablesdb/${DB}/tables`, { tableId: id, name, permissions: [], rowSecurity: false, enabled: true }), `criar ${id}`)
  console.log(`+ tabela ${id} criada`)
}

const ensureColumn = async (table, type, body) => {
  const listed = await call('GET', `${T(table)}/columns?queries[]=%7B%22method%22%3A%22limit%22%2C%22values%22%3A%5B500%5D%7D`)
  if (listed.status === 404 && dry) return console.log(`+ (dry) criaria ${table}.${body.key}`)
  const columns = must(listed, `colunas de ${table}`).columns ?? []
  if (columns.some((c) => c.key === body.key)) return console.log(`= ${table}.${body.key} já existe`)
  if (dry) return console.log(`+ (dry) criaria ${table}.${body.key}`)
  // texto: tipo novo do Appwrite ("varchar", Cloud e versões recentes) primeiro; "string" só se o servidor for antigo e recusar
  const kinds = type === 'string' ? ['varchar', 'string'] : [type]
  let created
  for (const kind of kinds) {
    created = await call('POST', `${T(table)}/columns/${kind}`, body)
    if (created.status < 400 || ![400, 404, 405].includes(created.status)) break
  }
  must(created, `criar ${table}.${body.key}`)
  console.log(`+ coluna ${table}.${body.key} criada`)
}

const waitColumns = async (table) => {
  for (let i = 0; i < 60; i++) {
    const columns = must(await call('GET', `${T(table)}/columns?queries[]=%7B%22method%22%3A%22limit%22%2C%22values%22%3A%5B500%5D%7D`), `colunas de ${table}`).columns ?? []
    if (columns.every((c) => c.status === 'available')) return
    await sleep(1500)
  }
  throw new Error(`Colunas de ${table} não ficaram disponíveis a tempo.`)
}

if (phase === 'phase1') {
  await ensureTable('school_answer_keys', 'Gabarito da escola')
  await ensureTable('school_exams', 'Provas abertas da escola')
  if (!dry) await sleep(1500)

  await ensureColumn('school_answer_keys', 'string', { key: 'correct_option', size: 1024, required: false })
  await ensureColumn('school_exams', 'string', { key: 'operator', size: 64, required: false })
  await ensureColumn('school_exams', 'string', { key: 'mode', size: 16, required: false })
  await ensureColumn('school_exams', 'string', { key: 'categories', size: 16, required: false, array: true })
  await ensureColumn('school_exams', 'string', { key: 'questions', size: 64, required: false, array: true })
  await ensureColumn('school_exams', 'datetime', { key: 'expires_at', required: false })
  await ensureColumn('school_exams', 'boolean', { key: 'used', required: false, default: false })

  await ensureColumn('school_answers', 'integer', { key: 'correct', required: false })
  await ensureColumn('school_answers', 'float', { key: 'score', required: false })
  await ensureColumn('school_answers', 'integer', { key: 'percentage', required: false })
  await ensureColumn('school_answers', 'boolean', { key: 'passed', required: false })
  await ensureColumn('school_answers', 'string', { key: 'keys', size: 1024, required: false, array: true })
  await ensureColumn('school_answers', 'string', { key: 'semester', size: 16, required: false })
  await ensureColumn('school_answers', 'string', { key: 'exam', size: 64, required: false })
  await ensureColumn('school_answers', 'string', { key: 'question_ids', size: 64, required: false, array: true })

  if (!dry) for (const table of ['school_answer_keys', 'school_exams', 'school_answers']) await waitColumns(table)

  // 1) gabarito: uma linha por questão, com o mesmo id da questão
  const questions = await listAll('school_questions')
  const keysExist = (await call('GET', T('school_answer_keys'))).status === 200
  const keys = new Set(keysExist ? (await listAll('school_answer_keys')).map((row) => row.$id) : [])
  let copied = 0
  for (const question of questions) {
    if (keys.has(question.$id) || !question.correct_option) continue
    copied++
    if (dry) continue
    must(await call('POST', `${T('school_answer_keys')}/rows`, { rowId: question.$id, data: { correct_option: question.correct_option }, permissions: [] }), `gabarito ${question.$id}`)
  }
  console.log(`${dry ? '(dry) ' : ''}gabarito copiado: ${copied} de ${questions.length} questões`)

  // 2) provas já feitas: recalcula nota, aprovação e gabarito (mesmo alinhamento tolerante que o app usava)
  const answers = await listAll('school_answers', { method: 'select', values: ['*', 'questions.*'] })
  let updated = 0
  for (const row of answers) {
    const list = row.questions ?? []
    const given = row.answers ?? []
    if (!list.length) { console.log(`! ${row.$id}: sem questões ligadas, mantida como está`); continue }

    const correctOptions = list.map((item) => item.correct_option ?? '')
    const correct = list.reduce((sum, item, index) => {
      const chosen = (given[index] && item.options?.includes(given[index]) ? given[index] : given.find((a) => !!a && item.options?.includes(a))) || given[index]
      return sum + (item.correct_option && chosen === item.correct_option ? 1 : 0)
    }, 0)
    const percentage = Math.round((correct / list.length) * 100)
    const data = {
      correct,
      score: Number(((correct / list.length) * 10).toFixed(1)),
      percentage,
      passed: percentage >= 70,
      keys: correctOptions,
      semester: row.completed_at ? getSemesterInfo(row.completed_at).label : null,
      question_ids: list.map((item) => item.$id),
    }
    updated++
    if (dry) continue
    must(await call('PATCH', `${T('school_answers')}/rows/${row.$id}`, { data }), `atualizar prova ${row.$id}`)
  }
  console.log(`${dry ? '(dry) ' : ''}provas recalculadas: ${updated} de ${answers.length}`)
  console.log('Fase 1 concluída. O app atual segue funcionando. Publique a função General e o app novo; depois rode a fase 2.')
} else if (phase === 'phase2') {
  // gabarito só no servidor; o app deixa de gravar provas (quem grava é a função)
  const column = await call('GET', `${T('school_questions')}/columns/correct_option`)
  if (column.status === 200) {
    must(await call('DELETE', `${T('school_questions')}/columns/correct_option`), 'remover school_questions.correct_option')
    console.log('- coluna school_questions.correct_option removida')
  } else console.log('= school_questions.correct_option já removida')

  for (const table of ['school_answers', 'school_questions']) {
    const current = must(await call('GET', T(table)), `ler ${table}`)
    must(await call('PUT', T(table), {
      name: current.name, enabled: current.enabled, rowSecurity: current.rowSecurity,
      permissions: ['read("users")'],
    }), `permissões de ${table}`)
    console.log(`~ ${table}: usuários só leem`)
  }
  console.log('Fase 2 concluída.')
} else {
  console.error('uso: phase1 [--dry] | phase2')
  process.exit(1)
}
