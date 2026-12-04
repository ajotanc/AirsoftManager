// Escolhe em qual Appwrite os scripts de migração/publicação rodam.
//   (padrão / --target local)  usa VITE_APPWRITE_* e APPWRITE_API_KEY do .env (o ambiente de desenvolvimento)
//   --target cloud             usa VITE_CLOUD_ENDPOINT, VITE_CLOUD_PORJECT_ID, VITE_CLOUD_DATABASE e VITE_CLOUD_API_SECRET do .env
// Qualquer valor também pode vir de variável de ambiente do sistema (útil em CI): APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID,
// APPWRITE_DATABASE_ID e APPWRITE_API_KEY, que têm prioridade sobre o .env.
import { existsSync, readFileSync } from 'node:fs'

const envFile = new URL('../../.env', import.meta.url)
export const fileEnv = existsSync(envFile)
  ? Object.fromEntries(
      readFileSync(envFile, 'utf8').split(/\r?\n/)
        .filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => l.trim()).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    )
  : {}

const argv = process.argv.slice(2)
const targetIndex = argv.indexOf('--target')
export const targetName = targetIndex >= 0 ? argv[targetIndex + 1] : 'local'
if (!['local', 'cloud'].includes(targetName)) throw new Error('Use --target local ou --target cloud.')

const names = targetName === 'cloud'
  ? { endpoint: 'VITE_CLOUD_ENDPOINT', project: 'VITE_CLOUD_PORJECT_ID', database: 'VITE_CLOUD_DATABASE', key: 'VITE_CLOUD_API_SECRET' }
  : { endpoint: 'VITE_APPWRITE_ENDPOINT', project: 'VITE_APPWRITE_PROJECT_ID', database: 'VITE_APPWRITE_DATABASE_ID', key: 'APPWRITE_API_KEY' }

const pick = (name, override) => process.env[override] || fileEnv[names[name]]

export const endpoint = pick('endpoint', 'APPWRITE_ENDPOINT')
export const project = pick('project', 'APPWRITE_PROJECT_ID')
export const DB = pick('database', 'APPWRITE_DATABASE_ID')
export const key = pick('key', 'APPWRITE_API_KEY')

const missing = Object.entries({ endpoint, project, DB, key }).filter(([, value]) => !value).map(([name]) => names[{ DB: 'database' }[name] ?? name])
if (missing.length) throw new Error(`Faltam no .env (alvo ${targetName}): ${missing.join(', ')}`)

export const dry = argv.includes('--dry')
export const flags = argv

/** Descrição do alvo para mostrar antes de mexer (sem a chave). */
export const describeTarget = () => `${targetName.toUpperCase()}  ${endpoint}  projeto ${project}  banco ${DB}`
