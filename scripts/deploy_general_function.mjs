// Publica a função "General" (functions/General) no Appwrite pela API: empacota, envia e espera o build.
//   node scripts/deploy_general_function.mjs [--target cloud] [--dry]
// Usa a chave de API do .env (nunca no Git). Também garante a variável DATABASE_ID da função.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { endpoint, project, DB, key, dry, describeTarget, targetName } from './lib/target.mjs'

const fileEnv = Object.fromEntries(readFileSync(new URL("../.env", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]))
// mensalidades: a própria função roda no dia 1 às 8h de Brasília (o cron do Appwrite é em UTC: 11h UTC), em qualquer alvo (o "dev" é o servidor pessoal).
const SCHEDULE = '0 11 1 * *'

console.log('Alvo:', describeTarget())

const FUNCTION_ID = 'general'
const headers = { 'X-Appwrite-Project': project, 'X-Appwrite-Key': key }
const api = async (method, path, body, extra = {}) => {
  const res = await fetch(`${endpoint}${path}`, { method, headers: { ...headers, ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) }, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined, ...extra })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${json.message ?? ''}`)
  return json
}

// users.write: a função grava os rótulos (papéis) das contas
const SCOPES = ['databases.read', 'databases.write', 'tables.read', 'tables.write', 'columns.read', 'columns.write', 'rows.read', 'rows.write', 'users.read', 'users.write']

// cria a função se ainda não existir (plano gratuito: 2 funções no total)
const found = await fetch(`${endpoint}/functions/${FUNCTION_ID}`, { headers })
if (found.status === 404) {
  if (dry) { console.log('(dry) criaria a função General'); process.exit(0) }
  await api('POST', '/functions', {
    functionId: FUNCTION_ID, name: 'General', runtime: 'node-22', execute: ['users', 'guests'], events: [], schedule: SCHEDULE, timeout: 30,
    enabled: true, logging: true, entrypoint: 'src/main.js', commands: '',
    scopes: SCOPES,
  })
  console.log('função General criada')
} else {
  console.log('função General já existe: atualiza os escopos e publica o código novo')
  if (!dry) await api('PUT', `/functions/${FUNCTION_ID}`, { name: 'General', runtime: 'node-22', execute: ['users', 'guests'], events: [], schedule: SCHEDULE, timeout: 30, enabled: true, logging: true, entrypoint: 'src/main.js', commands: '', scopes: SCOPES })
}
if (dry) { console.log('(dry) publicaria o código'); process.exit(0) }

// variáveis da função (cria ou atualiza). O que é secreto (chave do Gemini) o Appwrite nunca mostra de volta.
const wanted = [
  { key: 'DATABASE_ID', value: DB },
  { key: 'TEAM_NAME', value: fileEnv.VITE_TEAM_NAME },
  { key: 'TEAM_MOTTO', value: fileEnv.VITE_TEAM_MOTTO },
  { key: 'DUE_DATE', value: fileEnv.VITE_DUE_DATE },
  { key: 'MONTHLY_FEE', value: fileEnv.VITE_MONTHLY_FEE },
  { key: 'GEMINI_API_KEY', value: process.env.GEMINI_API_KEY || fileEnv.GEMINI_API_KEY || fileEnv.VITE_GEMINI_API_KEY, secret: true },
]
const variables = (await api('GET', `/functions/${FUNCTION_ID}/variables`)).variables ?? []
for (const { key: name, value, secret = false } of wanted) {
  if (!value) { console.log(`variável ${name} sem valor no .env: pulada`); continue }
  const existing = variables.find((v) => v.key === name)
  if (!existing) await api('POST', `/functions/${FUNCTION_ID}/variables`, { variableId: 'unique()', key: name, value, secret })
  else if (secret || existing.value !== value) await api('PUT', `/functions/${FUNCTION_ID}/variables/${existing.$id}`, { key: name, value, secret })
}

// empacota functions/General (package.json + src) em tar.gz
// caminho relativo: o tar do Git Bash lê "C:" como nome de máquina
const dir = mkdtempSync('.general-deploy-')
const archive = join(dir, 'code.tar.gz')
execFileSync('tar', ['-czf', archive, '-C', 'functions/General', 'package.json', 'src'])
const form = new FormData()
form.append('entrypoint', 'src/main.js')
form.append('commands', '')
form.append('activate', 'true')
form.append('code', new Blob([readFileSync(archive)], { type: 'application/gzip' }), 'code.tar.gz')

const deployment = await api('POST', `/functions/${FUNCTION_ID}/deployments`, form)
rmSync(dir, { recursive: true, force: true })
console.log('enviado:', deployment.$id)

for (let i = 0; i < 60; i++) {
  const current = await api('GET', `/functions/${FUNCTION_ID}/deployments/${deployment.$id}`)
  if (current.status === 'ready') { console.log('pronto:', deployment.$id); process.exit(0) }
  if (current.status === 'failed') throw new Error(`Build falhou: ${current.buildLogs ?? ''}`)
  await new Promise((r) => setTimeout(r, 2000))
}
throw new Error('O build não terminou a tempo; confira no console do Appwrite.')
