// Cargos configuráveis: o código só conhece o CATÁLOGO de capacidades (o que o sistema sabe fazer); quais capacidades cada cargo tem fica na tabela
// `roles` e é editado em Configurações. Cada capacidade vira um rótulo (label) da conta no Appwrite, que as permissões das tabelas leem.
// O app tem o espelho deste arquivo em src/constants/permissions.ts; src/constants/permissions.parity.test.ts garante que não divergem.

/** key: nome da capacidade; group: seção na tela de cargos; label/description: o que aparece para quem configura. */
export const CAPABILITIES = [
  { key: 'operators.view', group: 'Gestão', label: 'Ver a lista de operadores', description: 'Abre a lista de operadores (sem dados pessoais).' },
  { key: 'operators.manage', group: 'Gestão', label: 'Gerir operadores', description: 'Altera nota, cursos, status e cargo dos operadores. Só atribui cargos que tenham, no máximo, as capacidades de quem atribui.' },
  { key: 'operators.personal_data', group: 'Gestão', label: 'Ver CPF e dados de saúde', description: 'Lê os dados pessoais e de saúde de todos os operadores.' },
  { key: 'birthdays.view', group: 'Gestão', label: 'Ver aniversariantes', description: 'Abre a lista de aniversariantes.' },
  { key: 'events.view', group: 'Eventos', label: 'Ver a lista de eventos', description: 'Abre a lista de eventos da gestão.' },
  { key: 'events.manage', group: 'Eventos', label: 'Gerir eventos', description: 'Cria, edita e exclui eventos; finaliza a missão, libera a lista extra, inscreve operadores e convidados e responde caronas.' },
  { key: 'events.checkin', group: 'Eventos', label: 'Fazer check-in nos eventos', description: 'Confirma a presença de operadores e convidados no dia do evento (e dá o XP).' },
  { key: 'events.health', group: 'Eventos', label: 'Ver a ficha médica do evento', description: 'Exporta CPF e dados de saúde de quem confirmou presença no evento.' },
  { key: 'tournaments.manage', group: 'Eventos', label: 'Gerir torneios', description: 'Cria torneios, gera chaves, joga as partidas e mexe no ranking.' },
  { key: 'guests.manage', group: 'Gestão', label: 'Gerir convidados', description: 'Vê e edita os convidados de todos os operadores.' },
  { key: 'schedules.manage', group: 'Gestão', label: 'Gerir cronogramas', description: 'Cria, edita, exclui e finaliza qualquer cronograma.' },
  { key: 'school.view', group: 'Gestão', label: 'Acessar a escola', description: 'Faz as provas da escola tática e acompanha o próprio desempenho. Recruta e visitante ficam de fora.' },
  { key: 'finance.manage', group: 'Financeiro', label: 'Gerir o financeiro', description: 'Cobranças, confirmação de pagamento, metas e caixa.' },
  { key: 'armory.manage', group: 'Armaria', label: 'Gerir a armaria', description: 'Manutenção e arsenal dos operadores.' },
  { key: 'settings.manage', group: 'Sistema', label: 'Gerir as configurações', description: 'Altera as configurações do sistema e abre o painel de administração.' },
  { key: 'roles.manage', group: 'Sistema', label: 'Gerir cargos e permissões', description: 'Cria, edita e remove cargos.' },
  { key: 'broadcast.generate', group: 'Sistema', label: 'Gerar comunicados', description: 'Gera os textos de comunicado com IA e envia notificações ao time.' },
  { key: 'map.manage', group: 'Sistema', label: 'Gerir o mapa tático', description: 'Simulação, desenho e mapa global.' },
];

export const CAPABILITY_KEYS = CAPABILITIES.map((capability) => capability.key);

/**
 * Rótulo da conta no Appwrite para a capacidade: só letras e números, até 36 caracteres.
 * Ex.: "events.manage" -> "cEventsManage". As permissões das tabelas usam esse nome (ex.: label:cEventsManage).
 */
export const capabilityLabel = (key) => `c${key.split(/[._]/).map((part) => part[0].toUpperCase() + part.slice(1)).join('')}`;

const MANAGER_VIEW = ['operators.view', 'birthdays.view'];
// a escola é conhecimento: todo operador e todo cargo de gestão participa; só recruta e visitante ficam de fora
const SCHOOL = ['school.view'];

/**
 * Cargos que já vêm cadastrados. `system`: o sistema depende dele (cadastro, matrícula): pode mudar as capacidades, não pode apagar.
 * `locked`: tem sempre todas as capacidades e não pode ser editado nem apagado (Administrador).
 * `limited`: acesso de visitante (perfil de convidado, sem escola, loadout, financeiro nem mensalidade).
 */
export const DEFAULT_ROLES = [
  { key: 'admin', name: 'Administrador', description: 'Vê e faz tudo.', capabilities: CAPABILITY_KEYS, system: true, locked: true },
  {
    key: 'administrative', name: 'Gestão Administrativa', description: 'Operadores, eventos, torneios, convidados e cronogramas.', system: false, locked: false,
    capabilities: [...MANAGER_VIEW, 'operators.manage', 'operators.personal_data', 'events.view', 'events.manage', 'events.checkin', 'events.health', 'tournaments.manage', 'guests.manage', 'schedules.manage', ...SCHOOL],
  },
  { key: 'financial', name: 'Financeiro', description: 'Cobranças, metas e caixa.', system: false, locked: false, capabilities: [...MANAGER_VIEW, ...SCHOOL, 'finance.manage'] },
  { key: 'event', name: 'Eventos', description: 'Eventos e torneios.', system: false, locked: false, capabilities: [...MANAGER_VIEW, ...SCHOOL, 'events.view', 'events.manage', 'events.health', 'tournaments.manage'] },
  { key: 'media', name: 'Comunicação & Mídias', description: 'Cria e gere eventos; vê aniversariantes e operadores.', system: false, locked: false, capabilities: [...MANAGER_VIEW, ...SCHOOL, 'events.view', 'events.manage'] },
  { key: 'armorer', name: 'Armaria', description: 'Manutenção e arsenal.', system: false, locked: false, capabilities: [...MANAGER_VIEW, ...SCHOOL, 'armory.manage'] },
  { key: 'uniform', name: 'Padrão & Equipamentos', description: 'Só olha: lista de operadores e aniversariantes.', system: false, locked: false, capabilities: [...MANAGER_VIEW, ...SCHOOL] },
  { key: 'operator', name: 'Operador', description: 'Membro ativo da equipe; participa da escola.', capabilities: [...SCHOOL], system: true, locked: false },
  { key: 'recruit', name: 'Recruta', description: 'Em matrícula; vira Operador quando paga.', capabilities: [], system: true, locked: false },
  { key: 'visitor', name: 'Visitante', description: 'Convidado com acesso limitado.', capabilities: [], system: true, locked: false, limited: true },
  { key: 'instructor', name: 'Instrutor', description: 'Instrutor de fora do time: acesso de visitante, com o mapa tático.', capabilities: [], system: false, locked: false, limited: true },
];

/** Chave de um cargo novo: minúsculas, números e "_", começando por letra, até 36 caracteres (cabe no id da linha). */
export const isValidRoleKey = (key) => typeof key === 'string' && /^[a-z][a-z0-9_]{1,35}$/.test(key);

/** Devolve só as capacidades que existem no catálogo, sem repetir. */
export const sanitizeCapabilities = (capabilities) => [...new Set((Array.isArray(capabilities) ? capabilities : []).filter((key) => CAPABILITY_KEYS.includes(key)))];
