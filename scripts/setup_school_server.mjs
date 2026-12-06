// Aplica, em um Appwrite (desenvolvimento ou Cloud), tudo o que o app novo precisa no servidor:
//   1) aceite de termos/privacidade (colunas em operators);
//   2) progresso (XP, nível, prestígio, insígnias) em operator_progress, que só o servidor escreve, com a cópia do que já existe;
//   3) escola corrigida no servidor, fase 1 (tabelas novas, colunas de nota, cópia do gabarito, recálculo das provas antigas);
//   4) tabelas de notificações, criação/publicação das funções (functions/) e papéis dos operadores gravados como rótulos das contas.
//   Fase 2 também fecha as escritas diretas nas tabelas operators, payments, cashflow, goals, settings e rankings.
// Os passos 1 a 4 só ADICIONAM e não atrapalham o app que já está no ar.
// Depois de publicar o app novo, rode de novo com --phase2 para remover o gabarito das questões e fechar a escrita.
//
//   node scripts/setup_school_server.mjs --target cloud --dry              ensaio: mostra o que faria, sem alterar nada
//   node scripts/setup_school_server.mjs --target cloud --yes              fase 1 + funções
//   (publique o app novo)
//   node scripts/setup_school_server.mjs --target cloud --phase2 --app-published --yes
//
// O alvo "cloud" usa VITE_CLOUD_ENDPOINT, VITE_CLOUD_PORJECT_ID, VITE_CLOUD_DATABASE e VITE_CLOUD_API_SECRET do .env.
// A chave precisa dos escopos de banco (leitura e escrita de tabelas, colunas e linhas) e de funções (escrita).
// Pode rodar mais de uma vez: o que já existe é pulado.
import { spawnSync } from 'node:child_process'
import { describeTarget, flags, targetName } from './lib/target.mjs'

const has = (flag) => flags.includes(flag)
const dry = has('--dry')
const phase2 = has('--phase2')
const passthrough = ['--target', targetName, ...(dry ? ['--dry'] : [])]

console.log('Alvo:', describeTarget())
console.log(phase2
  ? 'Plano: fase 2 (remove o gabarito das questões e tira dos usuários a escrita em school_answers e school_questions).'
  : 'Plano: aceite de termos, progresso (XP/insígnias), escola fase 1 (só adicionam, copiam e recalculam) + criar/publicar as funções. Nada é apagado.')

if (phase2 && !dry && !has('--app-published')) {
  console.error('\nA fase 2 quebra o app antigo (ele grava provas e lê o gabarito direto). Publique o app novo e rode com --app-published para confirmar.')
  process.exit(1)
}
if (!dry && !has('--yes')) {
  console.error('\nNada foi alterado. Rode com --dry para ensaiar ou com --yes para aplicar neste alvo.')
  process.exit(1)
}

const run = (script, args) => {
  const result = spawnSync(process.execPath, [new URL(script, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), ...args], { stdio: 'inherit' })
  if (result.status !== 0) {
    console.error(`\nFalhou em ${script}. Corrija o problema e rode de novo: os passos já feitos são pulados.`)
    process.exit(result.status ?? 1)
  }
}

if (phase2) {
  run('./migrate_school_server_grading.mjs', ['phase2', ...passthrough])
  run('./migrate_permissions.mjs', ['lock', ...passthrough])
  run('./migrate_private.mjs', ['drop', ...passthrough])
  run('./migrate_audit2.mjs', ['bucket', ...passthrough])
  run('./migrate_audit2.mjs', ['drop', ...passthrough])
  run('./migrate_double.mjs', passthrough) // joule e mensalidade viram double (o app novo já grava número)
} else {
  run('./migrate_consent.mjs', passthrough)
  run('./migrate_progress.mjs', passthrough)
  run('./migrate_school_server_grading.mjs', ['phase1', ...passthrough])
  run('./migrate_notifications.mjs', passthrough)
  run('./migrate_benefits.mjs', passthrough) // antes de publicar a função monthly-fee, que lê a tabela
  run('./deploy_functions.mjs', passthrough)
  run('./migrate_roles.mjs', passthrough) // antes dos rótulos: eles saem das capacidades de cada cargo
  run('./migrate_permissions.mjs', ['labels', ...passthrough])
  run('./migrate_private.mjs', ['create', ...passthrough])
  run('./migrate_audit2.mjs', ['create', ...passthrough])
  run('./migrate_map_areas.mjs', passthrough)
  run('./migrate_table_names.mjs', passthrough) // por último: todas as tabelas já existem
}

console.log(dry ? '\nEnsaio concluído: nada foi alterado.' : phase2
  ? '\nConcluído. A escola agora só aceita provas corrigidas pela função.'
  : '\nConcluído. Próximo passo: publicar o app novo e, depois, rodar com --phase2 --app-published --yes.')
