# AirsoftManager (Éxodo Airsoft)

## Codebase Overview

PWA de gestão de equipe de airsoft: operadores e ranking, torneios, eventos e caronas, arsenal/loadout, escola tática, financeiro e mapa tático P2P.

**Stack**: Vue 3 + Vite + Pinia + PrimeVue 4 + PrimeFlex + Zod + Appwrite 2.x (TablesDB) + Netlify edge functions. Gerenciador de pacotes: `pnpm`.
**Estrutura**: `src/{views,components,services,stores,composables,constants}`, `functions/<área>` (uma função do Appwrite por área: `school`, `operators`, `finance`, `events`, `notifications`, `ai`, `monthly-fee`; código comum em `functions/shared`), `netlify/edge-functions/`, `scripts/` (migrações), `e2e/`.
**Autorização**: cargos e permissões são configuráveis (tabela `roles` → capacidades → rótulos da conta), sem nome de cargo no código; veja o mapa.

Arquitetura detalhada, modelo de dados, gotchas e guia de navegação: [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md). Contexto de domínio adicional: `.agents/AGENTS.md`.

## Regras do projeto

- Siga `D:\Apps\base_project_guidelines.md` e as regras globais do usuário (código em inglês; textos e comentários em pt-BR).
- Autorização real fica nas permissões do Appwrite; o router e o menu são só UX. Novas rotas `/management/*` precisam de guard de papel.
- Nunca coloque segredos em `scripts/`, em variáveis `VITE_*` ou em arquivos versionados.
- Ao desestruturar a store, use `storeToRefs` ou `useOperator()` para não perder reatividade.
- Atualize o mapa (`/cartographer`) depois de mudanças estruturais.

## Padrões de tela e de dados (seguir em toda tela nova)

- **CRUD:** `AppTable` + `AppFormDialog`, os dois alimentados pela MESMA lista `fields: IFields[]` (colunas e formulário). Validação com Zod via `zodResolver` (`Form`/`FormField` do `@primevue/forms`); nada de validação escrita à mão. Arquivo = campo `file` (`FileUpload`) com `requiredFile` e `currentFileUrl`; campo com visual próprio = slot `field-<nome>` do `AppFormDialog`. Exemplos: `Goals.vue`, `Events.vue`, `Maintenance.vue`, `RolesManager.vue`.
- **Depois de salvar ou excluir com sucesso, atualize a lista local** (substitui/acrescenta/remove o item); não recarregue do servidor.
- **Exclusão:** `useConfirm` com botões "Sim"/"Não"; toasts em pt-BR.
- **Controles só do PrimeVue:** `Button`, `InputText`, `InputNumber`, `Select`, `FileUpload`... Nunca `<button>`, `<input>` ou `<select>` crus, e nada de classe `p-button-*` (use `severity`, `size`, `text`, `rounded`). Campo de formulário usa `FloatLabel variant="in"`; filtro de barra (sem rótulo visível) tem `aria-label`; botão só com ícone tem `aria-label` e tooltip.
- **Cargos e permissões:** nenhum nome de cargo no código. O app usa `authStore.can('events.manage')`, a função usa `hasCapability(api, userId, 'events.manage')` e as permissões do Appwrite leem o rótulo da capacidade (`label:cEventsManage`). Capacidade nova: catálogo em `functions/shared/capabilities.js` E `src/constants/permissions.ts` (o teste de paridade confere), mais a permissão da tabela em `scripts/migrate_permissions.mjs`. Cargos e o que cada um pode se editam em Configurações.
- **Escrita no banco:** o que é de outra pessoa ou sensível passa pela função da área (uma ação por entrada no `main.js` dela, com teste unitário; ação nova com prefixo novo entra em `src/constants/functions.ts`); linhas do próprio operador nascem por `row.create`. O app só escreve direto onde a permissão da tabela/linha permite.
- **Números com casas decimais (dinheiro, joule):** coluna `double` (na API, `/columns/float` cria double) e `InputNumber`; nunca string nem inteiro.
- **Testes:** cada tela de CRUD tem um E2E (criar, editar, excluir) em `e2e/`; cada ação nova da função tem teste unitário; toda mudança de permissão tem teste em `e2e/permissions*.spec.ts`.
- **Banco:** só se mexe no desenvolvimento; a produção é aplicada pelos scripts em `scripts/migrate_*.mjs` (ver `docs/APPWRITE_CHANGES.md`).
