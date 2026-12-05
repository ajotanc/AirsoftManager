# Migração do Appwrite Cloud para o servidor próprio

| Ambiente | Endereço | Onde roda |
|---|---|---|
| Cloud (origem, em uso) | `fra.cloud.appwrite.io` | Appwrite Cloud, plano com limite de uso |
| Desenvolvimento e ensaio | `api-dev.ajotanc.com.br` | PC |
| Produção nova | `api.ajotanc.com.br` | VPS da Oracle (hoje com uma cópia antiga) |

**Economia do Cloud:** a conferência é feita contra uma foto salva no PC. O Cloud só é lido em duas situações: ao tirar a foto e na importação pelo Console. Antes de cada uma, olhe o painel de uso (Usage) no Cloud.

## Scripts

| Comando | O que faz |
|---|---|
| `node scripts/snapshot.mjs --target cloud` | Foto completa (usuários com hash, tabelas, linhas, arquivos) em `../AirsoftManager-snapshots/`. Só lê. |
| `node scripts/verify_import.mjs <foto>` | Compara o destino com a foto: ids, valores, relacionamentos, datas, permissões, senhas e arquivos. Não lê o Cloud. |
| `node scripts/rewrite_file_urls.mjs --dry` / `--yes` | Troca os links de arquivo gravados nas linhas pelos do destino. Nunca grava no Cloud. |
| `node scripts/restore_dates.mjs <foto> --dry` / `--yes` | Devolve às linhas as datas originais (a importação grava a data da migração). Rode por último. |

A foto tem dados pessoais e hashes de senha: não coloque no git nem em pasta sincronizada sem proteção.

## Foto de 03/12/2026

`../AirsoftManager-snapshots/cloud-2026-12-03`

- 41 usuários, todos com senha `argon2` e todos com operador (e o inverso).
- 268 arquivos (33,7 MB) em um bucket; 22 não são citados por nenhuma linha.
- 372 links em 372 linhas a reescrever; depois da troca não sobra endereço do Cloud nas linhas.
- 1 avatar já está quebrado no próprio Cloud (arquivo `avatar-6a920de000229ad5d542`).

A cópia que está na VPS e no `api-dev` é antiga e tem registros que não existem no Cloud (38 pagamentos, 1 usuário/operador, 1 torneio "TESTE" e alguns outros). Eles se perdem na troca; confirme antes que são testes.

## Ensaio no `api-dev` (feito em 04/12/2026)

O projeto antigo do `api-dev` foi apagado e recriado **com o mesmo ID** (`68d67d4d0008bced0bd6`). Antes disso: dump do banco em `../AirsoftManager-snapshots/api-dev-db-2026-12-03.sql.gz`.

1. Console: apagar o projeto antigo, criar `Airsoft Manager` com o mesmo ID e uma chave de API com todos os escopos (gravar em `APPWRITE_API_KEY` no `.env`, sem aspas).
2. Settings → Migrations → Appwrite (Cloud): usuários, bancos e arquivos, **sem funções** (a `MonthlyFee` falha por escopo inválido na 2.5.0 e duplicaria cobranças).
3. `node scripts/verify_import.mjs <foto>`: só podem diferir `$createdAt` e os links.
4. `node scripts/setup_school_server.mjs --yes` e depois `--phase2 --app-published --yes`. A fase 1 publica as funções por área: o `.env` precisa de `VITE_VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` (e a pública vai também para o Netlify). Onde ainda existir a função `general`, apague com `node scripts/deploy_functions.mjs --remove-legacy` depois de publicar o app.
5. `node scripts/rewrite_file_urls.mjs --yes`
6. `node scripts/restore_dates.mjs <foto> --yes`
7. Recriar as plataformas web: `localhost`, `airsoft.ajotanc.com.br`, `exodoairsoft.netlify.app`.

### Resultado

- 41 usuários (senhas iguais), 25 tabelas, 1675 linhas e 268 arquivos importados; estrutura idêntica antes da migração.
- Depois da migração, valores movidos ou convertidos conferidos: dados pessoais, XP/insígnias, telefones de convidados, joule, mensalidade e gabarito.
- 372 links reescritos; datas de 1674 linhas restauradas (a outra é uma nota repetida, removida pela migração).
- Diferenças esperadas: permissões novas, colunas movidas, joule e mensalidade numéricos.
- **Não restaurado:** data de cadastro dos 41 usuários e data dos 268 arquivos.

### Teste no app (04/12/2026, conta de administrador)

24 telas abertas sem requisição com erro e sem imagem apontando para o Cloud; só o avatar já quebrado não carrega. A `General` respondeu a `progress.sync`. Não testados: cadastros, edições, exclusões, envio de arquivo, recuperação de senha e outros cargos.

## Configurações do Auth (conferidas no `api-dev` em 04/12/2026)

São do projeto: refaça no projeto recriado da produção.

| Tela | Valor |
|---|---|
| Métodos | só e-mail e senha |
| Provedores sociais | todos desligados |
| Senha | mínimo 8, com maiúscula, minúscula, número e símbolo (igual à validação do cadastro e da redefinição) |
| Senhas vazadas | só verificação, sem recusar nem bloquear |
| Senhas comuns (Dictionary) | ligado; o app traduz a recusa. A comparação é exata e nenhuma senha da lista cumpre a regra de caracteres, então na prática não recusa nada a mais |
| Histórico e dados pessoais | desligados |
| Sessões | 365 dias, até 10 por usuário, encerradas ao trocar a senha, sem alerta por e-mail |
| Limite de usuários | sem limite |
| SMTP | próprio, `smtp.gmail.com`, porta 465, SSL, remetente "Êxodo Airsoft" |
| Modelos de e-mail | padrão; o app pede `pt-br` |

## Virada (produção)

Só depois do ensaio sem surpresas.

1. Combine a parada com o time: o que for cadastrado no Cloud depois da importação não vai junto.
2. Backup da VPS (`/opt/docker/backup-all.sh`) e confira que o dump do banco não está vazio.
3. Foto nova do Cloud (`snapshot.mjs --target cloud`).
4. Na VPS, faça um dump do banco, apague o projeto antigo do airsoft e crie um vazio **com o mesmo ID**. Não restaure backup da instância inteira: há outros projetos nela.
5. Importe do Cloud como no ensaio e confira com a foto nova.
6. Repita os passos 4 a 7 do ensaio com `$env:APPWRITE_ENDPOINT="https://api.ajotanc.com.br/v1"` e a chave do projeto da VPS.
7. Configure à mão o que a importação não leva: plataformas web (domínios do app), SMTP (a recuperação de senha depende dele), modelos de e-mail e chaves de API.
8. Publique o app apontando para `api.ajotanc.com.br`.
9. No Cloud, desative a `MonthlyFee` e mantenha o projeto parado por algumas semanas como reserva antes de apagar.

Feche o terminal ao terminar: as variáveis `APPWRITE_*` valem para tudo o que for rodado nele.
