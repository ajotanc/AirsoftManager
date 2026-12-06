# Mudanças no Appwrite (escola, XP/insígnias e aceite de termos no servidor)

Tudo abaixo já foi aplicado no **ambiente de desenvolvimento** (`api.ajotanc.com.br`, projeto `68d67d4d0008bced0bd6`).
O **Appwrite Cloud de produção** (`fra.cloud.appwrite.io`) ainda **não** foi alterado: o script `scripts/setup_school_server.mjs` aplica o mesmo lá.

## Como levar para a produção

1. `node scripts/setup_school_server.mjs --target cloud --dry` — ensaio, só leitura.
2. `node scripts/setup_school_server.mjs --target cloud --yes` — executa, nesta ordem: aceite de termos (colunas em `operators`), **progresso** (`operator_progress` + cópia do XP, nível, prestígio e insígnias atuais), **escola fase 1** e a **função `General`**. Só adiciona, copia e recalcula; o app que está no ar continua funcionando.
3. Publicar o app novo (ele lê o progresso da tabela nova e chama a função).
4. `node scripts/setup_school_server.mjs --target cloud --phase2 --app-published --yes` — **fase 2** (remove o gabarito e fecha a escrita da escola).
5. Conferir: abrir uma prova e enviar; fazer um check-in e confirmar um pagamento (XP sobe uma vez); `/management/operators` (coluna Escola); `/privacy` e `/terms`; cadastro de visitante pedindo o aceite.

Defina também `VITE_CONTACT_EMAIL` no ambiente do site: é o contato que a Política de Privacidade mostra para o titular exercer seus direitos (sem ele, o texto manda usar o canal da equipe no aplicativo).

Pré-requisitos no Cloud: a chave `VITE_CLOUD_API_SECRET` com escrita em tabelas, colunas e linhas **e escrita em funções**; vaga para a 2ª função (o plano gratuito permite 2: `MonthlyFee` + `General`).
As colunas de texto são criadas como **`varchar`** (tipo novo do Appwrite); o script só cai para `string` se o servidor recusar `varchar`.
**Importante:** o progresso precisa ser copiado (passo 2) **antes** de publicar o app: o app novo ignora as colunas `xp`, `level`, `prestige` e `badges` de `operators`.

## O que foi ADICIONADO

### Tabelas novas
| Tabela | Permissões | Para quê |
|---|---|---|
| `school_answer_keys` | nenhuma (só o servidor lê/escreve), `rowSecurity: false` | gabarito: 1 linha por questão, **com o mesmo id da questão** |
| `school_exams` | nenhuma (só o servidor), `rowSecurity: false` | provas abertas (impede reenviar a mesma prova e fixa quais questões foram sorteadas) |

| `operator_progress` | `read("users")`, sem escrita para o app, `rowSecurity: false` | XP, nível, prestígio e insígnias; **1 linha por operador, com o mesmo id do operador**; só a função grava |

Colunas:
- `operator_progress`: `xp` (inteiro, padrão 0), `level` (inteiro, padrão 1), `prestige` (inteiro, padrão 0), `badges` (lista de texto, 255).
- `school_answer_keys`: `correct_option` (texto, 1024).
- `school_exams`: `operator` (texto, 64), `mode` (texto, 16: `category` ou `recovery`), `categories` (lista de texto, 16), `questions` (lista de texto, 64), `expires_at` (data), `used` (boolean, padrão `false`).

### Colunas novas em `school_answers`
`correct` (inteiro), `score` (decimal), `percentage` (inteiro), `passed` (boolean), `keys` (lista de texto, 1024: resposta certa de cada questão, na ordem de `answers`), `semester` (texto, 16, ex.: `2026.2`), `exam` (texto, 64: id da prova aberta), `question_ids` (lista de texto, 64: ordem das questões).

### Colunas novas em `operators`
`consent_accepted_at` (data) e `consent_version` (texto, 16): quando e qual versão dos Termos de Uso e da Política de Privacidade o usuário aceitou no cadastro. As colunas antigas `xp`, `level`, `prestige` e `badges` **continuam existindo**, mas o app novo não lê nem grava mais nelas (ficam obsoletas; podem ser removidas depois de um tempo).

### Função nova
- **`General`** (`id: general`, `node-22`, `path: functions/General`, `entrypoint: src/main.js`, `timeout: 30`, `logging: true`).
- **Execução:** `execute: ["users"]` (só usuário logado).
- **Escopos:** `databases.read/write`, `tables.read/write`, `columns.read/write`, `rows.read/write`.
- **Variável:** `DATABASE_ID` = id do banco do ambiente.
- **Ações:**
  - `ping`.
  - `school.start` e `school.submit`: prova da escola corrigida no servidor.
  - `progress.sync`: recalcula as insígnias do operador (o próprio, ou outro se o chamador for gestor); +50 XP por insígnia nova.
  - `event.checkin`: check-in do operador no evento. Papéis `admin` ou `administrative`. Dá o XP do tipo do evento, uma vez só.
  - `event.checkin_guest`: check-in do convidado. Mesmos papéis. Dá +25 XP a quem convidou.
  - `payment.settle`: confirma o pagamento. Papéis `admin` ou `financial`. Marca como pago, lança no caixa, soma à meta, dá +50 XP (+100 se for meta) ao pagador, ativa o operador se for matrícula e confirma a inscrição se for de torneio. Repetir não duplica.
- Sem dependências npm; republicar com `node scripts/deploy_general_function.mjs --target cloud`.
- A `General` também roda as mensalidades (cron) e gera os comunicados do Gemini: ver "Auditoria" abaixo.

## O que foi ALTERADO

### Dados (fase 1, recálculo)
Cada prova já existente em `school_answers` recebeu `correct`, `score`, `percentage`, `passed`, `keys`, `semester` e `question_ids`, calculados pelo gabarito atual e pelo mesmo alinhamento tolerante que o app usava. No desenvolvimento foram 65 provas; **no Cloud o ensaio contou 93**. Provas sem questões ligadas (nenhuma apareceu no ensaio do Cloud) ficariam sem nota e passariam a valer 0; o script avisa com `!`.

### Permissões (fase 2)
| Tabela | Antes | Depois |
|---|---|---|
| `school_answers` | `create/read/update/delete("users")` | `read("users")` |
| `school_questions` | `create/read/update/delete("users")` | `read("users")` |

Quem grava provas passa a ser **somente** a função.

## O que foi REMOVIDO
- Coluna **`school_questions.correct_option`** (fase 2). As respostas certas ficam só em `school_answer_keys`, que o app não lê. **Para voltar atrás:** recriar a coluna e copiar de `school_answer_keys` (mesmo id da questão), e restaurar as permissões antigas.

## Config do repositório (`appwrite.config.json`)
- Descreve o **estado final** (pós-fase 2): não rode `appwrite push` de tabelas **antes** de publicar o app novo.
- Foram incluídas a função `General`, as tabelas `school_answer_keys` e `school_exams`, as colunas novas de `school_answers` e a remoção de `correct_option`.
- Foram incluídas também 4 colunas de `settings` que **já existem no banco** (dev e Cloud) mas faltavam na config e seriam perdidas num push: `blue_team`, `yellow_team`, `rangers` (listas de texto, 255) e `split_teams` (boolean).

## Segurança: o que o operador não consegue mais
- Gravar o próprio XP, nível, prestígio ou insígnias: a tabela `operator_progress` não aceita escrita do app (testado: a gravação direta devolve 401).
- Disparar check-in, confirmação de pagamento ou sincronização de outro operador sem o papel certo: a função recusa com `forbidden`.
- Ganhar XP duas vezes pelo mesmo fato: check-in e pagamento são idempotentes.
- Virar admin, mexer em papel/status/nota de operador, marcar cobrança como paga ou mexer em caixa, metas, configurações e ranking: fechado (ver "Permissões e papéis" abaixo; provado por `e2e/permissions.spec.ts`).
- Limite que continua: as demais tabelas (eventos, torneios, cronogramas, arsenal etc.) ainda dão `create/update/delete("users")` no nível da tabela. Não são financeiras nem de papel, mas qualquer operador logado ainda edita linhas de outro nelas.

## Permissões e papéis (fecha a escalada de privilégio)
**Antes:** qualquer usuário logado podia alterar ou apagar qualquer linha de `operators` (inclusive o próprio `role`), `payments`, `cashflow`, `goals`, `settings` e `rankings`.

**Agora:**
- O papel continua em `operators.role`, mas só a função `General` escreve nele (ações `operator.register`, `operator.save`, `operator.manage`, `operator.presence`). O papel também é gravado como **rótulo (label) da conta** (`users.updateLabels`), e as permissões das tabelas leem o rótulo.
- Escopos novos da função `General`: **`users.read` e `users.write`** (o script `deploy_general_function.mjs` atualiza os escopos).
- Cadastro: o servidor só aceita `recruit` ou `visitor`, começa com `status=false`, ignora `rating`, `courses`, XP e relações. Perfil (`operator.save`) também ignora papel, status, nota, cursos e XP. Gestão (`operator.manage`): admin e administrativo; **só o admin** cria ou altera admins.
- Cobranças: o operador cria só para si e nunca já "paga" (`payment.create`); comprovante pela função (`payment.receipt`). Quem confirma é o financeiro/admin (`payment.settle`).

| Tabela | Permissões antes | Permissões agora | rowSecurity |
|---|---|---|---|
| `operators` | `create/read/update/delete("users")`, `read("guests")` | `read("users")`, `read("guests")` | `true` → `false` |
| `payments`, `cashflow`, `goals` | `create/read/update/delete("users")` | `read("users")` + `create/update/delete("label:admin")` e `("label:financial")` | `true` → `false` |
| `settings` | `read("guests")` + `create/read/update/delete("users")` | `read("users")`, `read("guests")` + `create/update/delete("label:admin")` | `true` → `false` |
| `rankings` | `create/read/update/delete("users")` | `read("users")` + `create/update/delete` para os rótulos `admin`, `event`, `media`, `administrative` | `true` → `false` |

**Ordem para produção** (feita por `setup_school_server.mjs`):
1. Fase 1: publica a função (escopos novos) e roda `migrate_permissions.mjs labels` (grava o papel de cada operador como rótulo; aditivo, não afeta o app atual).
2. Publica o app novo.
3. Fase 2 (`--phase2 --app-published`): roda `migrate_permissions.mjs lock` (troca as permissões acima; **quebra o app antigo**).

**Atenção:** quem muda o papel por fora do app (console do Appwrite, script) precisa atualizar também o rótulo da conta, senão o papel nas tabelas de dinheiro não acompanha. A sessão de teste (`dev-session.mjs create`) já grava o rótulo.

## Efeitos no app (já no código, a publicar)
- Provas abertas e corrigidas pela função (`src/services/general.ts`, `src/services/school.ts`, `Quiz.vue`, `Recovery.vue`).
- O sorteio passa a usar **todas** as questões da categoria (antes só as 100 primeiras; no Cloud isso deixava 69 de RESCOM de fora).
- `OperatorService.list()` agora busca `school_answers.*` (a coluna Escola da gestão ficava sempre pendente).
- Insígnias da escola só para módulo **aprovado** (antes bastava ter feito a prova).
- Insígnias: a maestria de habilidade agora usa a **média** dos votos (antes somava, por erro de precedência) e os cronogramas contam **todos** os do operador (antes só os do mês).
- Cadastro: aceite obrigatório dos Termos de Uso e da Política de Privacidade (`/terms` e `/privacy`), com data e versão gravadas.
- Mapa tático: os avisos de GPS viram toast (antes `alert()`); o painel não esconde mais o mapa quando as configurações chegam depois da tela.

## Não mudou, mas vale saber
- Os testes E2E rodam só no ambiente de desenvolvimento e criam dados com prefixo `[E2E]`, apagados no fim; no desenvolvimento não restou nada.

## Auditoria: correções que mexem no Appwrite
**1. Dados pessoais e de saúde em tabela própria (`operator_private`).**
- Antes: CPF, RG, tipo sanguíneo, nomes dos pais, endereço, plano de saúde, contato de emergência, alergias e medicação ficavam em `operators`, que todo usuário logado lê.
- Agora: essas 19 colunas vivem em **`operator_private`** (id = id do operador). Permissão da tabela: `read` para os rótulos `admin`, `administrative` e `event`; `rowSecurity` ligado, com `read("user:<id>")` na linha do dono. **Só a função escreve.** Telefone e Instagram continuam em `operators` (contato da equipe).
- `scripts/migrate_private.mjs create` cria a tabela e copia os dados (aditivo). `drop` **apaga as colunas antigas de `operators`** (as 19 + `xp`, `level`, `prestige`, `badges`) depois de conferir que tudo foi copiado, e **quebra o app antigo**.
- Colunas **removidas de `operators`**: `identity`, `general_registration`, `blood_type`, `mother_name`, `father_name`, `cep`, `address`, `address_number`, `neighborhood`, `city`, `state`, `health_plan`, `health_plan_name`, `health_plan_number`, `emergency_contact`, `emergency_contact_phone`, `allergies`, `continuous_medication`, `medication_details`, `xp`, `level`, `prestige`, `badges`. **Para voltar atrás:** recriar as colunas e copiar de `operator_private` / `operator_progress`.

**2. Uma função só (plano grátis).**
- A `General` passou a rodar as mensalidades (agendamento `0 11 1 * *` UTC = 8h de Brasília no dia 1, em qualquer alvo, inclusive o servidor pessoal) e a gerar comunicados com o Gemini (`broadcast.generate`).
- **Produção: antes de publicar, desative ou apague a função antiga `MonthlyFee`** (id `6970254e0028502152c5`), senão as duas geram cobranças no dia 1. A mensalidade antiga cobrava só 25 operadores (sem paginação); a nova cobra todos e não duplica.
- Variáveis novas da `General` (o `deploy_general_function.mjs` grava a partir do `.env`): `TEAM_NAME`, `TEAM_MOTTO`, `DUE_DATE`, `MONTHLY_FEE` e a secreta **`GEMINI_API_KEY`** (usa `VITE_GEMINI_API_KEY` do `.env` se não houver `GEMINI_API_KEY`). No Netlify, a variável do Gemini deixa de ser necessária.
- A edge function `generate-broadcast` do Netlify foi **removida** (também tinha um bug: devolvia erro com variável inexistente quando o Gemini falhava). `metadata` e `sitemap` continuam no Netlify, porque precisam responder em `/events/*` e `/sitemap.xml` do próprio site.

**3. Limite de 25 linhas.** As 25 listagens do app sem limite explícito passaram a pedir até 1000 linhas (o Appwrite devolvia só 25).

**4. `school_exams`.** `school.start` apaga as provas abertas vencidas há mais de um dia, para a tabela não crescer sem parar.

**Ordem em produção** (`setup_school_server.mjs`): fase 1 cria `operator_private` + copia, rótulos, escola e a função; publica o app novo; fase 2 (`--phase2 --app-published`) aplica as permissões e apaga as colunas antigas.

## Auditoria, parte 2: todas as tabelas fechadas e listas sem limite
**Antes:** 17 tabelas ainda davam `create/update/delete("users")`: qualquer operador logado alterava ou apagava linhas de outro (eventos, torneios, cronogramas, arsenal, caronas, inscrições etc.).

**Agora** (`node scripts/migrate_permissions.mjs lock`, que também ajusta as linhas existentes):
- **Gestão** (só o papel escreve; `rowSecurity` desligado): `events`, `tournaments`, `tournament_matches`, `tournament_teams`, `tournament_registrations` (admin, event, media, administrative), `maintenance` (admin, armorer) e `schedules` (admin, administrative). Leitura continua para todos (e `read("guests")` em `events`).
- **Do operador** (`rowSecurity` ligado; qualquer usuário cria, só o dono altera/apaga pela permissão da linha, mais os papéis): `arsenals`, `loadouts` (admin, armorer), `vehicles`, `skill_ratings`, `feedbacks` (admin), `participations`, `visitor_participations`, `carpools`, `carpool_requests` (admin, event, media, administrative) e `visitors` (admin, administrative).
- **Linhas que já existiam abertas a todos** (`participations`, `visitors`, `carpools`, `carpool_requests`, `feedbacks`, `visitor_participations`, `vehicles`) passam a ter permissão só do dono. O script confere o dono pela relação de cada tabela e deixa como está a linha cujo dono não encontra.
- Um cliente só consegue dar permissão de linha a si mesmo (o Appwrite recusa conceder a outro usuário). Por isso, o que mexe em linha de outra pessoa foi para a função `General`: `feedback.like` (curtir), `carpool.respond` (motorista aceita/recusa), `schedule.finalize` (líder registra o relatório, só a partir do dia, uma vez só) e `tournament.register` (inscrição: gratuito confirma, pago fica pendente até o pagamento ser confirmado).
- **Limite que continua:** qualquer operador ainda pode CRIAR uma linha em nome de outro (ex.: uma participação ou uma nota de habilidade com outro `operator`/`voter`); o Appwrite não valida isso por permissão. Não consegue alterar nem apagar o que já existe.

**Listas com mais de 100 linhas.** O app agora lê todas as páginas (`listAllRows` em `src/services/appwrite.ts`, de 100 em 100) nas 39 listagens que tinham `Query.limit(1000)`, então listas grandes não são mais cortadas.

**Pagamentos pelo admin.** Admin e financeiro continuam criando, editando e apagando cobranças de qualquer operador (inclusive mensalidade com bônus), direto na tabela, pelo rótulo do papel. Operador comum só cria para si, nunca já paga.

**Limite de requisições (429).** O Appwrite limita as chamadas por minuto; o app agora tenta de novo até 3 vezes nas chamadas da função `General` quando recebe 429. No E2E, os testes de permissão rodam num projeto à parte, depois dos demais.

## Auditoria, parte 3: arquivos, pagamentos, notas, convidados, presença
Tudo isso foi aplicado **só no desenvolvimento**. Para a produção, o `setup_school_server.mjs` já inclui os passos (fase 1: `migrate_audit2.mjs create`; fase 2, com o app novo publicado: `migrate_permissions.mjs lock`, `migrate_audit2.mjs bucket` e `migrate_audit2.mjs drop`).

**Arquivos (bucket).** Antes: `create/update/delete("users")` com `fileSecurity` desligado, então qualquer operador trocava ou apagava a foto, o comprovante ou a nota fiscal de outro. Agora: `fileSecurity` ligado; qualquer usuário envia; quem enviou altera e apaga o próprio arquivo; os papéis `admin, financial, event, media, administrative, armorer` alteram e apagam; leitura para usuários e visitantes (as fotos aparecem em páginas públicas). Os arquivos que já existiam recebem o dono pelo id (`avatar-<operador>`, `nfe-<arsenal>`, `payment-<cobrança>`); capas, metas e comprovantes de caixa ficam só com os papéis. O id do bucket vem de `--bucket <id>` ou do único bucket do projeto.

**Pagamentos.** Tabela `payments`: leitura só para `admin` e `financial`, mais o dono pela permissão da linha (`rowSecurity` ligado). `payment.create` e a função das mensalidades gravam `read("user:<operador>")` na cobrança; as que já existiam recebem isso em `migrate_audit2.mjs create`. A cobrança nova feita pelo financeiro passa por `payment.create` (um cliente não consegue dar permissão a outro usuário).

**Notas de habilidade.** `skill_ratings` fica só para o `admin` escrever; o operador usa `rating.save` (uma nota por par votante/alvo, inteiro de 1 a 5 em cada uma das 6 habilidades; não avalia a si mesmo) e `rating.delete` (só o autor). O teste `src/services/rating.parity.test.ts` garante que o app e a função falam das mesmas habilidades. As notas repetidas que existiam (fica a mais nova) são apagadas por `migrate_audit2.mjs create`.

**Convidados.** O telefone saiu de `visitors` para a nova tabela **`visitor_private`** (id = id do convidado; leitura pelo operador que convidou, `admin` e `administrative`). `guest.save` cria e altera. **Coluna removida:** `visitors.phone`. Para voltar atrás: recriar a coluna e copiar de `visitor_private`.

**Presença do mapa.** Nova tabela **`operator_presence`** (id = id do operador; `is_online`, `last_seen`; leitura para usuários; cada um altera só a própria linha, direto no banco, sem chamar a função a cada 20 segundos). A criação da primeira linha passa por `row.create`. **Colunas removidas de `operators`:** `is_online` e `last_seen`.

**Acesso anônimo.** `operators` deixou de ter `read("guests")` e `arsenals` deixou de ter `read("any")`: sem login, ninguém lê operadores nem armas. A página do QR de equipamento usa a ação pública `arsenal.verify` (a função passou a ser executável por `guests`), que devolve só nome, tipo, FPS, joule, série e codinome/telefone do dono. `events` e `settings` seguem legíveis por visitantes (página inicial e metadados de compartilhamento).

**Ficha médica do evento.** `operator_private` perdeu a leitura do papel `event`: só `admin`, `administrative` e o próprio dono leem. A ficha do evento vem da ação `event.health`, que devolve CPF e dados de saúde só de quem confirmou presença naquele evento (papéis `admin`, `administrative`, `event`).

**Perfil e cronograma.** `operator.save` passou a ter **lista de campos permitidos** (`PROFILE_FIELDS` em `security.js`): uma coluna nova só é editável pelo operador se for adicionada lá. O líder de um cronograma (evento ou manutenção) altera descrição, data e operadores por `schedule.update` e finaliza por `schedule.finalize`; a gestão (`admin`, `administrative`) altera tudo.

**Mudou na função General:** ações novas `rating.save`, `rating.delete`, `guest.save`, `schedule.update`, `event.health` e `arsenal.verify` (pública); `operator.presence` foi removida. A função agora é executável por `users` e `guests`.

**Decisão sobre ícones e CSS.** `remixicon` fica: o app usa 155 ícones dele (insígnias e identidade militar como espada, caveira, radar, mira, espião) que o `primeicons` não tem. `primeflex` fica: são centenas de classes utilitárias em dezenas de telas e trocar tudo por Tailwind sem teste visual é risco sem ganho. As duas bibliotecas coexistem de propósito. (Revisto depois: o `primeflex` saiu e as classes foram convertidas para Tailwind v4, conferidas por comparação de estilos calculados; veja o `CLAUDE.md`.)

## Cargos configuráveis, etapa 1: catálogo, tabela `roles` e cargos padrão
Primeira de quatro etapas (as próximas trocam as checagens de cargo do app e da função por capacidades e criam a tela em Configurações). **Nada do que existe mudou de comportamento:** hoje nada lê a tabela nova.

- **Catálogo de capacidades** (18, em `functions/General/src/capabilities.js`, espelho em `src/constants/permissions.ts`, com teste de paridade): o que o sistema sabe fazer, agrupado em Gestão, Eventos, Financeiro, Armaria e Sistema. Cada capacidade vira um **rótulo da conta** no Appwrite (`events.manage` → `cEventsManage`), que as permissões das tabelas passarão a ler.
- **Tabela nova `roles`** (id = chave do cargo, a mesma de `operators.role`): `name`, `description`, `capabilities` (lista), `system`, `locked`. Leitura para usuários; **ninguém do app escreve** (só a função General, nas próximas etapas). `node scripts/migrate_roles.mjs [--dry] [--target cloud]` cria a tabela e cadastra os cargos padrão; é aditiva e **não sobrescreve** cargo que já existe (para não perder o que for editado). Também avisa se algum operador tem um cargo sem cadastro.
- **Cargos padrão**: Administrador (todas as capacidades, travado), Gestão Administrativa, Financeiro, Eventos, Comunicação & Mídias (cria e gere eventos, vê aniversariantes e operadores), Armaria, Padrão & Equipamentos, e os três do sistema, que não podem ser apagados: **Operador, Recruta e Visitante**. A capacidade `school.view` ("Acessar a escola") vem em todos os cargos, menos Recruta e Visitante.
- **O que muda quando as próximas etapas entrarem** (hoje o app dá aos cargos de gestão mais do que o cargo da lista acima): **Escola:** todo operador e todo cargo de gestão passa a ver o item "Escola" do menu (hoje só os cargos de gestão veem; o operador comum chega pelo painel); recruta e visitante ficam de fora. Mídia segue criando e gerindo eventos como hoje.
- Na produção, o `setup_school_server.mjs` roda o `migrate_roles.mjs` na fase 1.

## Cargos configuráveis, etapas 2 a 4: tudo por capacidade
O que era fixo no código (cargo → permissão) agora é configurável em **Configurações → Cargos e permissões** (só quem tem `roles.manage`, por padrão o Administrador). Ajustes pedidos nesta rodada: **Mídia também cria e gere eventos** e **a escola é de todos os operadores e cargos de gestão, menos Recruta e Visitante** (capacidade `school.view`, que substituiu `school.manage`).

**Como funciona**
- `operators.role` guarda a chave do cargo; a tabela `roles` diz as capacidades dele. A função `General` confere **capacidades** (nunca o nome do cargo) em tudo: check-in, financeiro, convidados, cronograma, ficha médica, comunicados, gestão de operadores, criação em nome de outro etc. (`functions/General/src/permissions.js`).
- Cada capacidade vira um **rótulo da conta** no Appwrite (`events.manage` → `cEventsManage`); mais o rótulo do próprio cargo quando a chave é só letras e números (rótulo não aceita `_`). As permissões das tabelas e do bucket leem os rótulos de capacidade. `role.save` atualiza os rótulos de todos que têm o cargo (a mudança vale na hora, sem mexer em cada pessoa).
- Regras: ninguém concede capacidade que não tem; ninguém mexe em quem tem mais poder que ele; o Administrador é **travado** (todas as capacidades, não se edita nem se apaga); Operador, Recruta e Visitante são do sistema (editam capacidades, não se apagam); cargo em uso não se apaga. Atribuir cargo continua em `operator.manage`, que agora também exige que as capacidades do cargo atribuído sejam as de quem atribui ou menos.
- App: `authStore.can('events.manage')` etc. no menu, nas rotas (`meta.can`) e nas telas. Saíram `isAdmin`, `isManager`, `isEventManagement`, `isFinancialManagement`, `isAdministrativeManagement`, `isArmorer`, `requiresAdmin` e `ROLES`. O menu e as rotas são só UX; a barreira é o Appwrite e a função.

**Tabelas (permissões por capacidade)** — `node scripts/migrate_permissions.mjs lock`:

| Capacidade | Escreve (cria/altera/apaga) |
|---|---|
| `finance.manage` | `payments` (e lê), `cashflow`, `goals` |
| `settings.manage` | `settings`, `skill_ratings` |
| `events.manage` | `events` (lê também visitante); altera/apaga `participations`, `visitor_participations`, `carpools`, `carpool_requests` |
| `tournaments.manage` | `tournaments`, `tournament_matches`, `tournament_teams`, `tournament_registrations`, `rankings` |
| `schedules.manage` | `schedules` |
| `armory.manage` | `maintenance`; altera/apaga `arsenals`, `loadouts` |
| `operators.manage` | altera/apaga `vehicles`, `feedbacks` |
| `guests.manage` | altera/apaga `visitors`; lê e altera `visitor_private` |
| `operators.personal_data` | lê `operator_private` |

`roles` só a função escreve. No bucket, `update/delete` de arquivo de outro: `events.manage`, `finance.manage`, `armory.manage`, `operators.manage`, `settings.manage`.

**Ordem em produção** (`setup_school_server.mjs`): a fase 1 roda `migrate_roles.mjs` (cria `roles` e os cargos padrão) e depois `migrate_permissions.mjs labels`, que grava os rótulos de capacidade de cada operador (aditivo: o app antigo e as permissões antigas continuam valendo); a fase 2 (com o app novo publicado) troca as permissões das tabelas e do bucket pelos rótulos de capacidade. **Nada do que foi editado em Configurações é sobrescrito** ao rodar de novo.

## Campos decimais em `double` (Appwrite 2.x)
Os valores em dinheiro já eram `double` (`payments.amount`, `cashflow.amount`, `goals.target_amount`/`current_amount`, `tournaments.price`, `school_answers.score`). Faltavam três, convertidos por `node scripts/migrate_double.mjs [--dry] [--target cloud]`:
- `settings.monthly_fee`: era `integer` (perdia os centavos da mensalidade).
- `arsenals.joule` e `maintenance.joule`: eram texto ("1.40"); agora número, com `InputNumber` de duas casas e exibição "1,40".
Na API, o endpoint que cria coluna decimal é `/columns/float` e o tipo gravado é `double`. O Appwrite não troca o tipo de uma coluna, então o script cria uma `double` temporária, copia os valores, apaga a antiga e renomeia. **Em produção rode com o app novo já publicado** (o app antigo grava o joule como texto). A fase 2 do `setup_school_server.mjs` já inclui o passo. Para voltar atrás: criar de novo a coluna com o tipo antigo e copiar os valores.

## Áreas do mapa tático (`map_areas`)
As zonas do mapa saíram do código e passaram para a tabela **`map_areas`** (sem segurança por linha: `read("users")`; criar, alterar e apagar só com `label:cMapManage`). Colunas: `name`, `color` (`#rrggbbaa`, a opacidade do preenchimento vem no código), `points` (JSON `[[lat,lng],...]`), `labels` (JSON `[{text, at}]`, `at` nulo = centro) e `z` (ordem de desenho). Um **rótulo solto** é uma linha com `points` vazio e um único rótulo com posição.
`node scripts/migrate_map_areas.mjs [--dry] [--target cloud]` cria a tabela e, se estiver vazia, cadastra as 7 áreas originais de `src/constants/mapAreas.json`. É aditiva, já está na fase 1 do `setup_school_server.mjs` e deve rodar **antes** de publicar o app (sem a tabela o app mostra as áreas originais, mas não consegue salvar). O que foi desenhado no desenvolvimento **não** vai junto: para levar, atualize o JSON antes de rodar.
A linha de alerta, os rótulos "ZONA PROIBIDA" e as bases A/B continuam no código/Configurações.

## Correções na função General (lacunas apontadas pelo mapa)
- **Escola:** `school.start` e `school.submit` agora exigem `school.view` (recruta e visitante não fazem prova). No app, `isSchoolLocked` é falso sem essa capacidade, então ninguém é empurrado para a escola sem poder fazer a prova.
- **404 em vez de 500:** `schedule.finalize`, `feedback.like`, `tournament.register` e `operator.save` (sem cadastro).
- **Caronas:** aceitar pedido exige vaga (`no_seats`); recusar continua livre.
- **Torneios:** inscrição nova só com o torneio aberto (`closed`).
- **Cobrança do operador (`payment.create`):** só matrícula, meta e inscrição de torneio; o valor é decidido no servidor (matrícula = `MONTHLY_FEE`; torneio = preço do torneio; meta = valor positivo até R$ 100.000, para uma meta que existe); só campos conhecidos; nunca já paga. Mensalidade avulsa e outras categorias são do financeiro.
- **`payment.settle`:** a meta passa a ser **recalculada** (soma dos pagamentos pagos dela) em vez de incrementada, e isso acontece antes do marcador do caixa; repetir ou retomar uma confirmação interrompida não soma duas vezes. Em dev o valor das metas já batia com a soma dos pagamentos; **em produção confira** (`goals.current_amount` contra a soma dos pagamentos pagos de cada meta) antes de subir: se houver diferença, o primeiro pagamento confirmado depois da subida corrige a meta para a soma.
- Testes: 14 novos testes unitários (escola, cobrança, torneio, carona, meta) e E2E ajustados.

## Funções por área, notificações e cargo Instrutor (dezembro/2026)

Substitui o que as seções anteriores dizem sobre a função `General` e o `deploy_general_function.mjs`, que deixaram de existir.

- **Funções:** `school`, `operators`, `finance`, `events`, `notifications` (cron `0 11 * * *` UTC), `ai` e `monthly-fee` (cron `0 11 1 * *` UTC). Publicar com `node scripts/deploy_functions.mjs`; só depois de publicar o app novo, repetir com `--remove-legacy` para apagar a `general`.
- **Tabelas novas** (`migrate_notifications.mjs`): `notifications` e `push_subscriptions`, com relacionamento `operator` (cascata), sem permissão de tabela e com segurança por linha.
- **Coluna nova** `roles.limited` e cargo **Instrutor** (`migrate_roles.mjs`): acesso de visitante (sem escola, loadout, financeiro e mensalidade). O cargo é atribuído na tela de Operadores.
- **Nomes das tabelas** em português (`migrate_table_names.mjs`); IDs e permissões não mudam.
- **Web Push:** `VITE_VAPID_PUBLIC_KEY` no app (inclusive no Netlify) e `VAPID_PRIVATE_KEY` só no `.env` do deploy, que a grava como variável secreta. Trocar o par invalida as inscrições dos aparelhos.
- **Avisos:** aniversariante do dia, evento novo, comunicado enviado pela Central, pagamento confirmado (para quem pagou) e comprovante enviado (para quem tem `finance.manage`), mensalidade nova, vencendo (3 dias antes e no dia) e atrasada (semanal por um mês), cadastro novo (para quem tem `operators.manage`), véspera de evento (confirmados), carona pedida e respondida, escalação em cronograma, torneio com inscrições abertas, abertura e fim da recuperação da escola, nível e insígnia, meta alcançada. Todas as funções, menos a `ai`, precisam das chaves VAPID.
- No servidor, tudo acima entra pelo `setup_school_server.mjs`.

## Benefícios de mensalidade (dezembro/2026)

Menu **Financeiro > Benefícios** (`/management/finance/benefits`, `finance.manage`): isenção ou desconto na mensalidade de um operador.

- **Tabela nova** `benefits` (`migrate_benefits.mjs`, aditivo; entra no `setup_school_server.mjs` antes de publicar as funções): `operator` (relação, cascata), `percent` (double: 50 = meia, 100 = isenção; a tela usa um Select e o servidor só aceita esses dois), `recurring` (vale todo mês até excluir), `reference` ("MM/AAAA", só quando não é recorrente) e `reason`. Leitura: `finance.manage` + o operador dono (permissão da linha); escrita só pela função `finance` (`benefit.save` / `benefit.delete`).
- **Relação nova** `payments.benefit` ↔ `benefits.payments` (`onDelete: setNull`: excluir o benefício não apaga cobrança, que é o comprovante).
- **Mensalidade** (`monthly-fee`): vale o benefício de maior percentual (sem somar). Isenção = cobrança de valor 0 já `paid`, sem aviso; parcial = valor reduzido. Descrição: `Mensalidade · MM/AAAA · Isento | Bônus 50% | Fixo 50%`.
- **Regras do `benefit.save`:** mês de um benefício que não é recorrente precisa ser o atual ou futuro e ainda sem cobrança do operador; cobrança já criada nunca é alterada (um recorrente novo vale a partir da próxima geração); benefício já aplicado só muda o motivo.
- A matrícula não tem benefício (nasce no cadastro, com o valor cheio).
- **Produção:** rodar `node scripts/migrate_benefits.mjs --target cloud` e publicar `finance` e `monthly-fee` (`deploy_functions.mjs`) antes do próximo dia 1.
