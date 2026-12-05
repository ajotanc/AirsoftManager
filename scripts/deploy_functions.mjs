// Publica as funções de functions/<id> no Appwrite pela API: cria ou atualiza, grava as variáveis, envia o código e espera o build.
//   node scripts/deploy_functions.mjs [--target cloud] [--dry] [--remove-legacy] [--only=<id>]
// --remove-legacy apaga a antiga função "general" (faça só depois que o app novo estiver publicado).
// Usa a chave de API do .env (nunca no Git).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { endpoint, project, DB, key, dry, flags, describeTarget, fileEnv } from './lib/target.mjs'

console.log('Alvo:', describeTarget())

const headers = { 'X-Appwrite-Project': project, 'X-Appwrite-Key': key }
const api = async (method, path, body) => {
  const form = body instanceof FormData
  const res = await fetch(`${endpoint}${path}`, { method, headers: { ...headers, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${json.message ?? ''}`)
  return json
}

const env = (name) => process.env[name] || fileEnv[name]
const database = { key: 'DATABASE_ID', value: DB }
const monthly = [{ key: 'MONTHLY_FEE', value: env('VITE_MONTHLY_FEE') }, { key: 'DUE_DATE', value: env('VITE_DUE_DATE') }]
// quem envia avisos precisa das chaves do Web Push (a privada nunca vai para o app)
const push = [{ key: 'VAPID_PUBLIC_KEY', value: env('VITE_VAPID_PUBLIC_KEY') }, { key: 'VAPID_PRIVATE_KEY', value: env('VAPID_PRIVATE_KEY'), secret: true }]
const READ = ['databases.read', 'tables.read', 'rows.read']
const WRITE = [...READ, 'rows.write']
// users.write: grava os rótulos (capacidades) das contas
const ACCOUNTS = [...WRITE, 'users.read', 'users.write']

// crons do Appwrite em UTC: 11h UTC = 8h de Brasília. commands 'npm install' só em quem envia push.
const FUNCTIONS = [
  { id: 'school', name: 'School', scopes: WRITE, variables: push, commands: 'npm install' },
  { id: 'operators', name: 'Operators', execute: ['users', 'guests'], scopes: ACCOUNTS, variables: push, commands: 'npm install' }, // guests: verificação pública do QR do equipamento
  { id: 'finance', name: 'Finance', scopes: ACCOUNTS, variables: [...monthly, ...push], commands: 'npm install' },
  { id: 'events', name: 'Events', scopes: WRITE, variables: push, commands: 'npm install' },
  { id: 'notifications', name: 'Notifications', scopes: WRITE, variables: push, commands: 'npm install', schedule: '0 11 * * *', timeout: 60 },
  { id: 'ai', name: 'AI', scopes: READ, variables: [{ key: 'TEAM_NAME', value: env('VITE_TEAM_NAME') }, { key: 'TEAM_MOTTO', value: env('VITE_TEAM_MOTTO') }, monthly[1], { key: 'GEMINI_API_KEY', value: env('GEMINI_API_KEY') || env('VITE_GEMINI_API_KEY'), secret: true }] },
  { id: 'monthly-fee', name: 'MonthlyFee', execute: [], scopes: WRITE, variables: [...monthly, ...push], commands: 'npm install', schedule: '0 11 1 * *', timeout: 60 }, // só o cron (ou a chave de API) dispara
]

const only = flags.find((flag) => flag.startsWith('--only='))?.slice('--only='.length)
const selected = FUNCTIONS.filter((fn) => !only || fn.id === only)
if (!selected.length) throw new Error(`Função desconhecida: ${only}`)

for (const { id, name, execute = ['users'], scopes, variables, schedule = '', timeout = 30, commands = '' } of selected) {
  const entrypoint = `${id}/src/main.js`
  const settings = { name, runtime: 'node-22', execute, events: [], schedule, timeout, enabled: true, logging: true, entrypoint, commands, scopes }
  const found = await fetch(`${endpoint}/functions/${id}`, { headers })
  if (dry) { console.log(`(dry) ${found.status === 404 ? 'criaria' : 'atualizaria'} a função ${name}`); continue }
  if (found.status === 404) await api('POST', '/functions', { functionId: id, ...settings })
  else await api('PUT', `/functions/${id}`, settings)

  // o que é secreto o Appwrite nunca mostra de volta
  const existing = (await api('GET', `/functions/${id}/variables`)).variables ?? []
  for (const { key: variable, value, secret = false } of [database, ...variables]) {
    if (!value) { console.log(`variável ${name}.${variable} sem valor no .env: pulada`); continue }
    const current = existing.find((v) => v.key === variable)
    if (!current) await api('POST', `/functions/${id}/variables`, { variableId: 'unique()', key: variable, value, secret })
    else if (secret || current.value !== value) await api('PUT', `/functions/${id}/variables/${current.$id}`, { key: variable, value, secret })
  }

  // pacote: functions/package.json + shared/ + a pasta da função (caminho relativo: o tar do Git Bash lê "C:" como nome de máquina)
  const dir = mkdtempSync('.function-deploy-')
  const archive = join(dir, 'code.tar.gz')
  try {
    execFileSync('tar', ['-czf', archive, '--exclude=*.test.js', '--exclude=test-support.js', '-C', 'functions', 'package.json', 'shared', id])
    const form = new FormData()
    form.append('entrypoint', entrypoint)
    form.append('commands', commands)
    form.append('activate', 'true')
    form.append('code', new Blob([readFileSync(archive)], { type: 'application/gzip' }), 'code.tar.gz')
    const deployment = await api('POST', `/functions/${id}/deployments`, form)
    let status = ''
    for (let i = 0; i < 90 && status !== 'ready'; i++) {
      await new Promise((r) => setTimeout(r, 2000))
      const current = await api('GET', `/functions/${id}/deployments/${deployment.$id}`)
      status = current.status
      if (status === 'failed') throw new Error(`Build da ${name} falhou: ${current.buildLogs ?? ''}`)
    }
    if (status !== 'ready') throw new Error(`O build da ${name} não terminou a tempo; confira no console do Appwrite.`)
    console.log(`${name} publicada: ${deployment.$id}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// a antiga função única: enquanto o app velho estiver no ar ela precisa existir
if (flags.includes('--remove-legacy') && (await fetch(`${endpoint}/functions/general`, { headers })).status === 200) {
  if (dry) console.log('(dry) apagaria a função general')
  else {
    await fetch(`${endpoint}/functions/general`, { method: 'DELETE', headers })
    console.log('função general apagada')
  }
}
