// Nomes das tabelas no console em português, como as criadas mais recentemente. Só o nome muda: ids, colunas, linhas e permissões ficam.
//   node scripts/migrate_table_names.mjs [--dry] [--target cloud]
import { endpoint, project, DB, key, dry, describeTarget } from './lib/target.mjs'

console.log('Alvo:', describeTarget())

const NAMES = {
  operators: 'Operadores', operator_progress: 'Progresso dos operadores', operator_private: 'Dados pessoais dos operadores', operator_presence: 'Presença dos operadores', roles: 'Cargos',
  arsenals: 'Arsenal', loadouts: 'Loadouts', vehicles: 'Veículos', skill_ratings: 'Notas de habilidade', rankings: 'Rankings',
  events: 'Eventos', participations: 'Presenças em eventos', visitors: 'Convidados', visitor_private: 'Telefone dos convidados', visitor_participations: 'Presenças de convidados',
  carpools: 'Caronas', carpool_requests: 'Pedidos de carona', feedbacks: 'Feedbacks', schedules: 'Cronogramas', maintenance: 'Manutenções',
  payments: 'Pagamentos', goals: 'Metas', cashflow: 'Caixa', settings: 'Configurações', map_areas: 'Áreas do mapa',
  school_questions: 'Questões da escola', school_answers: 'Provas da escola', school_answer_keys: 'Gabarito da escola', school_exams: 'Provas abertas da escola',
  tournaments: 'Torneios', tournament_teams: 'Times do torneio', tournament_registrations: 'Inscrições em torneios', tournament_matches: 'Partidas do torneio',
  notifications: 'Notificações', push_subscriptions: 'Aparelhos com notificação',
}

const headers = { 'X-Appwrite-Project': project, 'X-Appwrite-Key': key, 'Content-Type': 'application/json' }
for (const [id, name] of Object.entries(NAMES)) {
  const url = `${endpoint}/tablesdb/${DB}/tables/${id}`
  const res = await fetch(url, { headers })
  if (res.status === 404) { console.log(`! tabela ${id} não existe: pulada`); continue }
  const table = await res.json()
  if (!res.ok) throw new Error(`ler ${id}: ${res.status} ${table.message}`)
  if (table.name === name) continue
  console.log(`${dry ? '(dry) ' : ''}${id}: "${table.name}" -> "${name}"`)
  if (dry) continue
  // as permissões e a segurança por linha vão junto: o que não é enviado seria zerado
  const updated = await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ name, permissions: table.$permissions, rowSecurity: table.rowSecurity, enabled: table.enabled }) })
  if (!updated.ok) throw new Error(`renomear ${id}: ${updated.status} ${(await updated.json()).message}`)
}
console.log(dry ? 'Ensaio concluído: nada foi alterado.' : 'Concluído.')
