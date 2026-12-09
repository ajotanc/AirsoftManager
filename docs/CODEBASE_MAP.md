---
last_mapped: 2026-11-10T22:51:40Z
total_files: 259
total_tokens: 410253
---

# Codebase Map

> Gerado pelo Cartographer em 2026-11-10 (atualização do mapa de 2026-11-09). Lido por 5 subagentes Sonnet. Trechos só vistos por amostragem estão em "Lacunas". Detalhes de banco/produção: [APPWRITE_CHANGES.md](APPWRITE_CHANGES.md).

## Visão geral

**AirsoftManager (Éxodo Airsoft)**: PWA de gestão de equipe de airsoft: operadores, ranking/XP/insígnias, torneios, eventos e caronas, arsenal/loadout, escola tática, financeiro e mapa tático P2P.

**Stack**: Vue 3 (`<script setup lang="ts">`) + Vite + Pinia + Vue Router + PrimeVue 4 + Tailwind CSS 4 (sem preflight; tema e tokens em `src/style.css`) + Zod + `@primevue/forms` + TanStack Query + Appwrite (SDK web 26, TablesDB, **Appwrite 2.x**) + Netlify (2 edge functions) + PWA. Gerenciador: `pnpm`.

```mermaid
graph TB
    subgraph Client[PWA Vue]
        Views[views admin/private/public]
        Comp[components: AppTable, AppFormDialog, ...]
        Stores[stores auth, settings]
        Svc[services]
    end
    subgraph Appwrite
        TDB[(TablesDB 33 tabelas)]
        Bucket[(Bucket General, fileSecurity)]
        RT[Realtime]
        Fn[7 funções por área + crons de aniversários e mensalidades]
    end
    subgraph Netlify
        Meta[edge metadata /events/*]
        Site[edge sitemap.xml]
    end
    Views --> Comp
    Views --> Stores
    Views --> Svc
    Stores --> Svc
    Svc -- leitura e CRUD de gestão --> TDB
    Svc -- ações confiáveis: callAction / row.create --> Fn
    Fn -- chave da execução, confere capacidade --> TDB
    Svc --> Bucket
    Svc --> RT
    Meta -- lê eventos públicos --> TDB
    Site -- lê eventos e torneios --> TDB
```

**Autorização (a ideia central)**: nenhum cargo é fixo no código. `operators.role` aponta para uma linha da tabela `roles`, que lista **capacidades** (18, catálogo em código). Cada capacidade vira um **rótulo da conta** no Appwrite (`events.manage` → `cEventsManage`); as permissões das tabelas e do bucket leem esses rótulos. O app usa `authStore.can('x')` (só UX); a função usa `hasCapability(api, userId, 'x')`. Cargos e permissões se editam em **Configurações → Cargos e permissões**.

## Estrutura de diretórios

```
src/
  views/{public,private,admin}   telas (admin = /management/*)
  components/                    AppTable, AppFormDialog, ColumnContent, Map, PaymentDialog, ...
    settings/RolesManager.vue    cargos e permissões (usa AppFormDialog + slot)
    operators/ tournament/ profile/ gamification/ header/ school/ legal/ skeleton/ admin/ home/ (Home pública: brasas e estande de tiro)
  services/                     XService por tabela + appwrite.ts, general.ts, owned.ts, role.ts, paginate
  stores/                       auth (cargos/capacidades), settings
  composables/                  useOperator, useSchedule, useGps
  constants/                    airsoft.ts, navigation.ts, permissions.ts (espelho do catálogo), legal.ts
  router/index.ts               guards + meta.can
  functions/                    utils.ts (IFields, upload, formatação), paginate.ts
functions/                      uma função do Appwrite por área + shared/ (ver módulo abaixo) + testes
netlify/edge-functions/         metadata.ts, sitemap.ts, lib/html.ts (+teste)
scripts/                        migrate_*.mjs (produção), dev-session.mjs, deploy_functions.mjs, lib/target.mjs
e2e/                            Playwright (projetos chromium e permissions)
docs/                           CODEBASE_MAP.md, APPWRITE_CHANGES.md
appwrite.config.json            estado final do schema (NÃO dar push de tabelas antes de publicar o app)
```

## Módulos

### Funções do Appwrite (`functions/`)
Um pacote só (`functions/package.json`, dependência `web-push`); cada pasta tem seu `src/main.js`, montado por `shared/handler.js`: `{action, payload}` + `x-appwrite-user-id`. Sem usuário só passa ação pública (`arsenal.verify`). O app escolhe a função pelo prefixo da ação (`src/constants/functions.ts`, com teste de paridade) e chama por `callAction`. O cliente REST (`shared/appwrite.js`) usa a chave da execução, que ignora permissões de linha: **toda checagem é em código**.

| Pasta | Ações |
|---|---|
| `school` | `school.start/submit` (prova corrigida no servidor) |
| `operators` | `operator.register/save/manage`, `role.save/delete`, `rating.save/delete`, `progress.sync`, `row.create`, `arsenal.verify` (pública) |
| `finance` | `payment.create/receipt/settle`, `benefit.save/delete` (benefício = isenção ou desconto na mensalidade; `benefits.js`) (comprovante enviado pelo próprio operador avisa quem tem `finance.manage`; ao confirmar, avisa quem pagou) |
| `events` | `event.announce`, `schedule.announce`, `tournament.announce`, `event.checkin*`, `event.health`, `guest.save`, `schedule.update/finalize`, `carpool.respond`, `feedback.like`, `tournament.register` |
| `notifications` | `push.subscribe/unsubscribe`, `broadcast.notify`; cron `0 11 * * *` UTC: aniversariantes e lembretes (`reminders.js`: mensalidade, véspera de evento, escola) |
| `ai` | `broadcast.generate` (Gemini; no modo notificação, uma frase curta) |
| `monthly-fee` | só o cron `0 11 1 * *` UTC: mensalidades (paginadas, sem duplicar; fora recruta, visitante e cargos de acesso limitado); aplica o benefício do mês (`functions/shared/benefits.js`): vale o maior percentual, isenção vira cobrança de valor 0 já `paid` com `· Isento`, parcial vira `· Bônus 50%` (um mês) ou `· Fixo 50%` (recorrente) e o `payment` guarda a relação `benefit` |
| `shared` | capacidades e permissões, progresso e insígnias, regras da escola, `notify.js` (só operadores ativos; sino + push; com `key` não repete) |

**Ação → o que exige**: `operator.manage` → `operators.manage` (+ regra do subconjunto); `role.*` → `roles.manage`; `payment.create` → `finance.manage` ou dono (nunca "paga"); `payment.settle` → `finance.manage`; `benefit.save/delete` → `finance.manage`; `event.checkin*` → `events.checkin`; `event.health` → `events.health`; `broadcast.generate` e `broadcast.notify` → `broadcast.generate`; `event.announce` → `events.manage`; `tournament.announce` → `tournaments.manage`; `schedule.announce` → líder ou `schedules.manage`; `row.create` → dono (ou `events.manage` em participações); `guest.save` → dono ou `guests.manage`; `schedule.update/finalize` → líder ou `schedules.manage`; `carpool.respond` → motorista ou `events.manage`; `rating.*`, `feedback.like`, `tournament.register`, `operator.save/register`, `school.*` → `school.view`.

Testes unitários (vitest, banco falso em memória, `shared/test-support.js`) ao lado de cada módulo; sem teste: `shared/progress.js`, `shared/appwrite.js` e os `main.js`.

### Serviços, stores, rotas (`src/`)
- **`services/appwrite.ts`**: cliente, `listAllRows` (pagina de 100 em 100; ignora `Query.limit` do chamador). **`action.ts`**: `callAction` (tenta de novo em 429, até 3x; erro vira `ActionError`). **`owned.ts`**: `createOwned`/`upsertOwned` → `row.create`.
- **Escrita**: confiável/sensível vai pela função da área; CRUD de gestão é direto na tabela (permissão por capacidade); leituras sempre diretas.
- **`operator.ts`**: o operador é a junção de 3 tabelas: `operators` + `operator_progress` (XP, só servidor) + `operator_private` (CPF/saúde, só dono e `operators.personal_data`). Presença em `operator_presence` (dono grava direto).
- **`stores/auth.ts`**: `roles`, `currentRole`, `capabilities`, `can/canAny/canManage`, `assignableRoles`, `roleName`, `setRole/dropRole`. `init()` carrega operador, pagamentos, provas e cargos.
- **`router/index.ts`**: `meta.can` (qualquer uma das capacidades; herdado do grupo) + travas de fluxo (perfil → arsenal → loadout → pagamentos em atraso → escola). `constants/navigation.ts` mostra o menu por capacidade.
- **Paridade app × função** (testes): `permissions.parity`, `school.parity`, `rating.parity`.

### Telas e componentes
- **Padrão CRUD** (`Events`, `Goals`, `Cashflow`, `Maintenance`, `Guests`, `Tournaments`, `Schedules`, `Vehicle`, `Ratings`, `RolesManager`): `AppTable` + `AppFormDialog` com a MESMA lista `fields: IFields[]`; Zod via `zodResolver`; lista local atualizada após salvar/excluir; exclusão com `useConfirm` ("Sim"/"Não").
- **`AppFormDialog`**: props `header, fields, resolver, initialValues, requiredFile, currentFileUrl, loading, submitLabel`; emite `submit(values, file)`, `close`, `field-change`; slot `field-<nome>` (visual próprio) e `extra-actions`; campo de arquivo se chama `file` (lido do estado do formulário, o Zod não precisa declará-lo); `Editor`, `Rating`, `ToggleSwitch`, `FileUpload` (mostra a imagem atual).
- **`AppTable`**: slots `header-actions`, `header-filter`, `extra-columns-start/end`, `actions`, `extra-button-page-*`; busca global por `_searchString` (objeto de relação sem rótulo vira vazio: não quebra a tabela). `ColumnContent` renderiza pelo nome do componente do campo.
- **Telas customizadas**: `Operators.vue` (edição em linha; `SelectButton` Operadores/Visitantes/Todos, abre em Operadores; exportações de dados pessoais exigem `operators.personal_data`), `Settings.vue` (+ `RolesManager`), `EventDetails.vue` (check-in = `events.checkin`; finalizar/convidados/lista extra = `events.manage`; ficha médica = `events.health`), `Tournament.vue` (`tournaments.manage`), `Dashboard.vue` (atalhos por capacidade), `Payments.vue` (serve membro e gestão pela rota), escola, mapa.
- **`Map.vue`** (~2000 linhas): Leaflet + malha P2P (`peer.ts`) + chat + presença (`operator_presence`, batimento a cada 20 s) + GPS; ferramentas de admin com `can('map.manage')`. Botão "Camadas do mapa" (Popover com `ToggleSwitch`): grade, desenhos das áreas, nomes das áreas (e bases A/B), metragem e, transmitindo, nomes dos operadores; a linha de alerta e "ZONA PROIBIDA" ficam sempre. Desenhos e nomes se ocultam por classe no contêiner (`hide-drawings`/`hide-labels` sobre `map-area-shape`/`map-area-label`, postas por `drawArea`), exceto no modo edição. A grade é alinhada à tela (eixos da imagem, `toScreenMeters`/`fromScreenMeters`): o menor número de células quadradas de 10 m que cobre a arena, centrado nela, colunas A, B, C… e linhas 1, 2, 3…. A metragem (m² de cada área e da arena, e o comprimento dos lados da arena) é geodésica (`polygonArea`, `formatLength`, `formatArea` em `functions/mapAreas.ts`); `placeMeasures` tira esses rótulos de cima dos outros (`rectsOverlap`, `slideOffsets`) a cada zoom e esconde o que não couber. A imagem baixada segue à risca as camadas ligadas (mesmo no modo edição).
- **Áreas do mapa**: `MapAreaEditor.vue` (modo edição com `map.manage`: criar, mover o desenho selecionado, ajustar pontos, ímã nas linhas, Shift = linha reta, cor, rótulos móveis, rótulos soltos (linha com `points` vazio), menu de contexto, Del/Esc; salva no "Salvar" ou ao sair do modo), `services/mapArea.ts` (tabela `map_areas`, escrita direta), `functions/mapAreas.ts` (desenho, ímã, reta), `components/color/` (seletor de cor vindo do projeto Patrimo). **Baixar Mapa** (quem tem alguma capacidade de gestão): PNG em alta resolução na proporção da arena (lado maior ~3840 px, até 16 MP), independente da tela, gerado num segundo mapa fora da tela. O arrasto prende só o centro da tela à arena (sem `maxBounds`, que falha com o mapa rotacionado).
- **Saúde da Equipe** (`FinanceHealthCard.vue`, Dashboard): saldo disponível de todos os anos e barra com o movimento do mês (`functions/cashflow.ts`).
- **Notificações**: `NotificationBell.vue` (painel), `usePush.ts` (permissão pedida ao entrar; quem já permitiu é reinscrito, salvo se desligou no switch; no iPhone só com o app instalado), ícones do push em `public/images/notification/`, `public/push-sw.js` (importado pelo service worker do PWA), tabelas `notifications` e `push_subscriptions`. O mapa tático começa **travado** (botão de cadeado, que vale também em tela cheia; só o modo edição solta).
- Controles são só PrimeVue (nada de `<button>`/`<input>` crus nem `p-button-*`); campo de formulário em `FloatLabel variant="in"`; filtro de barra com `aria-label`.

### Scripts, testes e configuração
- **`setup_school_server.mjs`** (`--target cloud`, `--dry`, `--yes`, `--phase2 --app-published`): **fase 1** (aditiva): consentimento → progresso → escola fase 1 → notificações (`migrate_notifications`) → publicar as funções → cargos (`migrate_roles`) → rótulos (`migrate_permissions labels`) → dados pessoais (`migrate_private create`) → `migrate_audit2 create`. **Publicar o app.** **Fase 2**: escola fase 2 → `lock` (permissões por capacidade) → `migrate_private drop` → `migrate_audit2 bucket` e `drop` → `migrate_double`. No fim, `migrate_table_names` (nomes das tabelas em português; os IDs não mudam).
- `deploy_functions.mjs`: publica as 7 funções (escopos, variáveis, crons; `VITE_VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` para o push; `GEMINI_API_KEY` secreta); `--remove-legacy` apaga a antiga `general`. `lib/target.mjs`: alvo `local` (VITE_APPWRITE_*) ou `cloud` (VITE_CLOUD_*). Scripts antigos soltos (`migrate_data.js`, `sync_schema.js`, `test_*.js` etc.) são obsoletos.
- **`dev-session.mjs`**: `create --role X` (usuário de teste sem e-mail, rótulos gravados a partir da tabela `roles`), `cleanup`, `seed-*`, `sweep` (apaga o que começa com `[E2E]`).
- **E2E** (`e2e/`): projeto `chromium` (CRUDs, a11y/axe a 320/375/390, eventos, torneio, escola, mapa/GPS, `roles-ui`, `roles-view-only`) e projeto `permissions` (depende do primeiro, 1 worker: `permissions*.spec.ts`, por causa do limite de requisições 429). `retries: 1`. Usuários dedicados nos testes de permissão. Helper `asUser` repete em 429.
- **Vitest**: `src/**/*.test.ts`, `functions/**/*.test.js`, `netlify/**/*.test.ts` (jsdom).

### Netlify edge functions
`metadata.ts` (Open Graph de `/events/:id`, com `esc()` de `lib/html.ts`) e `sitemap.ts`. Ficam no Netlify porque respondem na URL do próprio site e só leem dados públicos (`events`/`tournaments` precisam de leitura de visitante).

## Modelo de dados e permissões (33 tabelas)

| Tipo | Tabelas | Quem escreve |
|---|---|---|
| Só a função | `operators` (cargo, status, nota), `roles`, `operator_progress`, `school_exams`, `school_answer_keys`, `school_answers`, `school_questions` | funções (chave) |
| Notificações | `notifications` (o dono lê, marca e apaga as próprias), `push_subscriptions` (o app nunca lê) | nascem pelas funções |
| Gestão por capacidade | `events`, `schedules`, `maintenance`, `cashflow`, `goals`, `settings`, `skill_ratings`, `map_areas`, `tournaments`, `tournament_*`, `rankings` | rótulo `c...` na tabela |
| Do operador (linha do dono) | `arsenals`, `loadouts`, `vehicles`, `feedbacks`, `participations`, `visitor_participations`, `carpools`, `carpool_requests`, `visitors`, `operator_presence` | nasce por `row.create`; dono altera/apaga; capacidade gerente também |
| Privadas | `operator_private` (`operators.personal_data` + dono), `visitor_private` (`guests.manage` + quem convidou), `payments` (`finance.manage` + dono), `benefits` (`finance.manage` + operador dono; só a função escreve) | função (criação) |

Decimais em dinheiro e joule são `double` (na API, `/columns/float` cria double). Bucket com `fileSecurity`: quem enviou altera o próprio arquivo; capacidades gerentes alteram os de outros; leitura para usuários e visitantes.

## Fluxos

```mermaid
sequenceDiagram
    participant U as Operador
    participant App
    participant Fn as Operators
    participant DB as TablesDB
    U->>App: cadastra um arsenal
    App->>Fn: row.create {table: arsenals, data}
    Fn->>DB: whoIs + confere dono = quem chama
    Fn->>DB: create (chave) com update/delete do dono na linha
    Fn-->>App: {row}
    App-->>U: lista local atualizada (sem reler)
```

```mermaid
sequenceDiagram
    participant A as Admin
    participant App
    participant Fn as Operators
    participant AW as Appwrite (contas)
    A->>App: salva o cargo em Configurações
    App->>Fn: role.save {key, name, capabilities}
    Fn->>Fn: exige roles.manage e subconjunto das capacidades de quem salva
    Fn->>AW: grava o cargo e re-rotula todos que o têm
    Fn-->>App: {role, updated}
    App->>App: authStore.setRole (sem pedir tudo de novo)
```

Outros fluxos: **cadastro** (conta → `operator.register` só recruta/visitante, inativo → matrícula `payment.create` → `payment.settle` ativa e vira operador e sincroniza rótulos); **prova da escola** (`school.start` sem gabarito → `school.submit` corrige, XP, insígnias); **check-in** (`event.checkin` XP uma vez); **mapa** (presença por escrita direta no próprio registro + malha P2P entre aparelhos, posição nunca vai ao banco).

## Convenções

- Código em inglês; textos, comentários e mensagens em pt-BR. Rotas em inglês.
- Capacidade nova: catálogo em `capabilities.js` E `permissions.ts` (teste de paridade) + permissão da tabela em `migrate_permissions.mjs` + `appwrite.config.json` + teste `e2e/permissions*.spec.ts`.
- Ação nova da função: entrada em `main.js`, `hasCapability`, teste unitário.
- Mudança de banco: só no desenvolvimento, e como script `migrate_*.mjs` para a produção (+ nota em `APPWRITE_CHANGES.md`).
- Toda tela de CRUD tem um E2E criar/editar/excluir.

## Armadilhas (gotchas)

- **Camadas CSS:** `theme, base, primevue, components, utilities` (a mesma ordem no `cssLayer` do PrimeVue em `main.ts`). Utilitário vence o PrimeVue; `<style>` dos componentes, `leaflet.css` e `remixicon.css` não têm camada e vencem o utilitário.
- Os ajustes do PrimeVue em `src/style.css` ficam em `@layer components`. As paletas `blue/gray/green/red/yellow/orange/purple` do Tailwind apontam para as do tema do PrimeVue.
- **Tabelas no celular:** abaixo de `md` toda `DataTable` vira cartões (CSS em `src/style.css`); o rótulo de cada célula é o `header` da coluna, posto como `data-label` pelo `pt.column.bodyCell` de `main.ts`. O cabeçalho some, então não há ordenação por coluna no celular.
- **Peso no celular:** não há `manualChunks` (um chunk único de `node_modules` obrigava a baixar tudo na abertura). PDF, planilha e compressão de imagem entram por `import()` em `functions/utils.ts`; o precache do PWA leva só o código, os ícones e o `map.webp`, e as outras imagens entram no cache quando aparecem (`vite.config.ts`).
- **Alvos de toque:** interruptor, checkbox, bolinhas do carrossel, ícone de início do breadcrumb e todo botão só com ícone (fora de grupo de campos e paginador) têm área clicável de pelo menos 44px, maior que o desenho (bloco "Alvos de toque" em `src/style.css`; no botão é o `::before`, porque o `::after` do PrimeVue é de alinhamento; a bolinha de 8px usa o botão de 24px de `theme/exodo-preset.ts`). O rótulo flutuante tem 12px (`floatlabel` no preset; o padrão do Aura é 10px).
- **Carregamento da troca de tela:** `navigating` em `router/index.ts` liga uma `ProgressBar` fina na borda de baixo do cabeçalho (`header/Private.vue`, desktop e celular) quando o guard passa de 250ms esperando o servidor. Os gráficos da Transparência leem as cores dos tokens do tema (`--p-*`), porque o Chart.js não entende `var()`.
- **Título e região principal:** o `layout/Private.vue` envolve a tela em `<main>` e põe um `<h1 class="sr-only">` com o último item do breadcrumb (ou `meta.heading` da rota, como em `dashboard` e `profile`). A tela que desenha o próprio `<h1>` marca `meta: { ownHeading: true }` na rota, para não ficar com dois.
- O Tailwind só gera classe escrita por extenso no código; nomes montados vão em um mapa (`constants/grid.ts`) ou em `@source inline`.
- Appwrite aceita um PATCH que não muda o valor **sem checar permissão** (200): testes de permissão precisam mudar de fato o valor.
- Validação de campos vem **antes** da permissão (400 antes de 401): para provar permissão use linha existente ou confira as permissões da tabela.
- Chave de cargo com `_` não vira rótulo (só letras e números); só os rótulos de capacidade valem.
- Um cliente só consegue dar permissão de linha a si mesmo; por isso o que mexe em linha de outro passa por uma função.
- O esquema Zod descarta chaves não declaradas (por isso o arquivo é lido do estado do formulário).
- Limite de requisições (429) no Appwrite de desenvolvimento: o app e os testes repetem; permissões e CRUD rodam em projetos separados.
- `setLabels` substitui **todos** os rótulos da conta; mudar cargo por fora (console/script) exige atualizar os rótulos.
- Sem `Query.limit` útil: `listAllRows` pagina sempre; acima de 1000 linhas ainda lê tudo, em várias requisições.
- Nas funções, o que ainda não tem trava: leitura-modificação-escrita sem exclusão mútua em curtidas e no progresso (XP/insígnias), e a confirmação de pagamento não é transacional (se cair entre o caixa e o XP, a repetição devolve "já confirmado" e o XP daquele pagamento se perde; a meta é recalculada, então não soma duas vezes). `tournament.register` só confere se o torneio está aberto (não há campo de vagas) e `payment.create` do operador só aceita matrícula, meta e inscrição de torneio, com valor decidido no servidor.
- `settings` store: `init()` repetido empilha assinaturas do realtime (e usa o canal antigo `collections/documents`).
- `useAuthStore()` é chamado no topo de `navigation.ts`; desestruturar getters de store em telas (ex.: `Dashboard`, `Payments`) perde reatividade.
- Várias telas usam `ref`/`computed` sem importar (auto-import do Vite): não é erro.
- `Events.vue` e outras usam `dayjs` por auto-import.
- `VerifyOperator` fica em `views/public` mas a rota está no layout privado com `meta.can`.
- `/visitor-registration` não passa pela checagem do período de inscrição.
- Scripts obsoletos têm caminho de usuário fixo (`C:\Users\ajota\.appwrite\prefs.json`): não rodar.

## Guia de navegação

| Para... | Mexa em |
|---|---|
| criar uma tela de CRUD | copie `Goals.vue` (arquivo) ou `Guests.vue` (sem arquivo); `fields` + schema Zod + `AppTable` + `AppFormDialog`; rota com `meta.can`; item em `navigation.ts`; E2E |
| liberar/bloquear algo por cargo | capacidade em `functions/shared/capabilities.js` + `permissions.ts`; `can()` na tela; permissão da tabela; teste |
| nova ação confiável no servidor | `functions/<área>/src/<arquivo>.js` + `main.js` + teste; chamar com `callAction` no serviço |
| nova tabela do operador | tabela + permissão por capacidade/linha; regra em `functions/operators/src/ownership.js` (`RULES`); serviço com `createOwned`/`upsertOwned`; `dev-session.mjs` (limpeza) |
| nova regra de XP/insígnia | `badges-rules.js` / `school-rules.js` (+ espelho no app se existir, com teste de paridade) |
| alterar permissões em produção | `scripts/migrate_permissions.mjs` + `docs/APPWRITE_CHANGES.md` |
| coluna decimal | `double` (`/columns/float`) + `InputNumber`; `scripts/migrate_double.mjs` como modelo |

## Lacunas deste mapa
Lidos por amostragem (não linha a linha): `utils.ts`, `useGps.ts`, `peer.ts`, `badge.ts`, `tournament.ts`, `school.ts`, `event.ts`, a geometria Leaflet de `Map.vue`, o miolo dos scripts `migrate_permissions/private/audit2/school_server_grading` (descritos pelos cabeçalhos) e o final de `useSchedule.ts`.
