# AirsoftManager (Éxodo Airsoft)

## Codebase Overview

PWA de gestão de equipe de airsoft: operadores e ranking, torneios, eventos e caronas, arsenal/loadout, escola tática, financeiro e mapa tático P2P.

**Stack**: Vue 3 + Vite + Pinia + PrimeVue 4 + Tailwind CSS 4 + Zod + Appwrite 2.x (TablesDB) + Netlify edge functions. Gerenciador de pacotes: `pnpm`.
**Estrutura**: `src/{views,components,services,stores,composables,constants}`, `functions/<área>` (uma função do Appwrite por área: `school`, `operators`, `finance`, `events`, `notifications`, `ai`, `monthly-fee`; código comum em `functions/shared`), `netlify/edge-functions/`, `scripts/` (migrações), `e2e/`.
**Autorização**: cargos e permissões são configuráveis (tabela `roles` → capacidades → rótulos da conta), sem nome de cargo no código; veja o mapa.

Arquitetura detalhada, modelo de dados, gotchas e guia de navegação: [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md). Contexto de domínio adicional: `.agents/AGENTS.md`.

## Regras do projeto

- Siga `D:\Apps\base_project_guidelines.md` e as regras globais do usuário (código em inglês; textos e comentários em pt-BR).
- Autorização real fica nas permissões do Appwrite; o router e o menu são só UX. Novas rotas `/management/*` precisam de guard de papel.
- Nunca coloque segredos em `scripts/`, em variáveis `VITE_*` ou em arquivos versionados.
- Ao desestruturar a store, use `storeToRefs` ou `useOperator()` para não perder reatividade.
- Atualize o mapa (`/cartographer`) depois de mudanças estruturais.
- **Delegação:** nunca execute o trabalho por conta própria; sempre delegue a tarefa a um subagente. Não use sempre o Fable: use o Opus 5.5 nas tarefas mais simples.

## Padrões de tela e de dados (seguir em toda tela nova)

- **CRUD:** `AppTable` + `AppFormDialog`, os dois alimentados pela MESMA lista `fields: IFields[]` (colunas e formulário). Validação com Zod via `zodResolver` (`Form`/`FormField` do `@primevue/forms`); nada de validação escrita à mão. Arquivo = campo `file` (`FileUpload`) com `requiredFile` e `currentFileUrl`; campo com visual próprio = slot `field-<nome>` do `AppFormDialog`. Exemplos: `Goals.vue`, `Events.vue`, `Maintenance.vue`, `RolesManager.vue`.
- **Tabelas no celular** (abaixo de `md`) viram cartões, um por linha: o CSS está em `src/style.css` e o título de cada valor vem do `header` da `Column` (o `pt` de `src/main.ts` põe `data-label`). Coluna nova precisa de `header` em texto; sem cabeçalho na tela, não há ordenação por coluna no celular.
- **Ordem por data:** do mais recente para o mais antigo. O `AppTable` já abre ordenado pela primeira coluna `DatePicker` (`:sortByDate="false"` desliga, como em Aniversariantes); listas fora da tabela e filtros de mês seguem a mesma ordem.
- **Depois de salvar ou excluir com sucesso, atualize a lista local** (substitui/acrescenta/remove o item); não recarregue do servidor.
- **Exclusão:** `useConfirm` com botões "Sim"/"Não"; toasts em pt-BR.
- **Controles só do PrimeVue:** `Button`, `InputText`, `InputNumber`, `Select`, `FileUpload`... Nunca `<button>`, `<input>` ou `<select>` crus, e nada de classe `p-button-*` (use `severity`, `size`, `text`, `rounded`). Campo de formulário usa `FloatLabel variant="in"`; filtro de barra (sem rótulo visível) tem `aria-label`; botão só com ícone tem `aria-label` e tooltip. Cartão ou texto clicável que não puder ser `Button` leva `role="button"`, `tabindex="0"` e `@keydown.enter`/`@keydown.space` (veja `BirthdayList.vue`).
- **Botões da dashboard** (dock de atalhos, mapa, sino e qualquer botão só com ícone que entrar nela): 36px com ícone de 16px, com `size="small"` e `--p-button-sm-icon-only-width: 2.25rem` no contêiner, `font-size: 1rem` no ícone.
- **Estilo é Tailwind v4** (sem PrimeFlex e sem `tailwind.config.js`; tema em `src/style.css`). Utilitário no template; `style=""` não; `:style` só para valor calculado em tempo de execução. CSS (`<style>`) só quando não há como pôr classe: interior de componente do PrimeVue/Leaflet (`:deep`), `v-html`, pseudo-elemento, animação, gradiente/recorte ou estado composto. Classe montada em código precisa estar escrita por extenso (veja `constants/grid.ts`). CSS sem camada vence utilitário (use `!` só nesse caso). Escreva a forma canônica que o Tailwind IntelliSense sugere (`rounded-border`, `gap-1`, `max-w-30`). Sem preflight: `border` já define o estilo sólido, mas margens de `p`/`h*` são as do navegador. Breakpoints: `sm` 576, `md` 768, `lg` 992, `xl` 1200.
- **Cores 60/30/10 pelos tokens** (`src/style.css`; as cores vêm do `exodo-preset.ts`): 60% base `bg-exd-bg`, `bg-exd-bg-muted`; 30% estrutura `bg-exd-surface`, `bg-exd-brand`, `border-exd-border`, `text-exd-heading|text|soft|muted`; 10% acento `*-exd-accent` (CTA, foco, link, estado ativo; nunca em fundo amplo nem enfeite). Tela nova usa o token, não `surface-N`/`primary` direto.
- **Cargos e permissões:** nenhum nome de cargo no código. O app usa `authStore.can('events.manage')`, a função usa `hasCapability(api, userId, 'events.manage')` e as permissões do Appwrite leem o rótulo da capacidade (`label:cEventsManage`). Capacidade nova: catálogo em `functions/shared/capabilities.js` E `src/constants/permissions.ts` (o teste de paridade confere), mais a permissão da tabela em `scripts/migrate_permissions.mjs`. Cargos e o que cada um pode se editam em Configurações.
- **Escrita no banco:** o que é de outra pessoa ou sensível passa pela função da área (uma ação por entrada no `main.js` dela, com teste unitário; ação nova com prefixo novo entra em `src/constants/functions.ts`); linhas do próprio operador nascem por `row.create`. O app só escreve direto onde a permissão da tabela/linha permite.
- **Números com casas decimais (dinheiro, joule):** coluna `double` (na API, `/columns/float` cria double) e `InputNumber`; nunca string nem inteiro.
- **Testes:** cada tela de CRUD tem um E2E (criar, editar, excluir) em `e2e/`; cada ação nova da função tem teste unitário; toda mudança de permissão tem teste em `e2e/permissions*.spec.ts`.
- **Banco:** só se mexe no desenvolvimento; a produção é aplicada pelos scripts em `scripts/migrate_*.mjs` (ver `docs/APPWRITE_CHANGES.md`).
