// Cargos configuráveis. O app só conhece o CATÁLOGO de capacidades (o que o sistema sabe fazer); quais capacidades cada cargo tem fica na
// tabela `roles` e é editado em Configurações. Espelho de functions/shared/capabilities.js (a função usa o mesmo catálogo);
// src/constants/permissions.parity.test.ts garante que os dois não divergem.

export const CAPABILITIES = [
  { key: "operators.view", group: "Gestão", label: "Ver a lista de operadores", description: "Abre a lista de operadores (sem dados pessoais)." },
  { key: "operators.manage", group: "Gestão", label: "Gerir operadores", description: "Altera nota, cursos, status e cargo dos operadores. Só atribui cargos que tenham, no máximo, as capacidades de quem atribui." },
  { key: "operators.personal_data", group: "Gestão", label: "Ver CPF e dados de saúde", description: "Lê os dados pessoais e de saúde de todos os operadores." },
  { key: "birthdays.view", group: "Gestão", label: "Ver aniversariantes", description: "Abre a lista de aniversariantes." },
  { key: "events.view", group: "Eventos", label: "Ver a lista de eventos", description: "Abre a lista de eventos da gestão." },
  { key: "events.manage", group: "Eventos", label: "Gerir eventos", description: "Cria, edita e exclui eventos; finaliza a missão, libera a lista extra, inscreve operadores e convidados e responde caronas." },
  { key: "events.checkin", group: "Eventos", label: "Fazer check-in nos eventos", description: "Confirma a presença de operadores e convidados no dia do evento (e dá o XP)." },
  { key: "events.health", group: "Eventos", label: "Ver a ficha médica do evento", description: "Exporta CPF e dados de saúde de quem confirmou presença no evento." },
  { key: "tournaments.manage", group: "Eventos", label: "Gerir torneios", description: "Cria torneios, gera chaves, joga as partidas e mexe no ranking." },
  { key: "guests.manage", group: "Gestão", label: "Gerir convidados", description: "Vê e edita os convidados de todos os operadores." },
  { key: "schedules.manage", group: "Gestão", label: "Gerir cronogramas", description: "Cria, edita, exclui e finaliza qualquer cronograma." },
  { key: "school.view", group: "Gestão", label: "Acessar a escola", description: "Faz as provas da escola tática e acompanha o próprio desempenho. Recruta e visitante ficam de fora." },
  { key: "finance.manage", group: "Financeiro", label: "Gerir o financeiro", description: "Cobranças, confirmação de pagamento, metas e caixa." },
  { key: "armory.manage", group: "Armaria", label: "Gerir a armaria", description: "Manutenção e arsenal dos operadores." },
  { key: "settings.manage", group: "Sistema", label: "Gerir as configurações", description: "Altera as configurações do sistema e abre o painel de administração." },
  { key: "roles.manage", group: "Sistema", label: "Gerir cargos e permissões", description: "Cria, edita e remove cargos." },
  { key: "broadcast.generate", group: "Sistema", label: "Gerar comunicados", description: "Gera os textos de comunicado com IA e envia notificações ao time." },
  { key: "map.manage", group: "Sistema", label: "Gerir o mapa tático", description: "Simulação, desenho e mapa global." },
] as const;

export type Capability = (typeof CAPABILITIES)[number]["key"];

export const CAPABILITY_KEYS: Capability[] = CAPABILITIES.map((capability) => capability.key);

/** Capacidades agrupadas na ordem do catálogo, para a tela de cargos. */
export const CAPABILITY_GROUPS = CAPABILITIES.reduce<{ group: string; items: (typeof CAPABILITIES)[number][] }[]>((groups, capability) => {
  const found = groups.find((item) => item.group === capability.group);
  if (found) found.items.push(capability);
  else groups.push({ group: capability.group, items: [capability] });
  return groups;
}, []);

/** Rótulo da conta no Appwrite para a capacidade (só letras e números): "events.manage" -> "cEventsManage". */
export const capabilityLabel = (key: string): string => `c${key.split(/[._]/).map((part) => part[0]!.toUpperCase() + part.slice(1)).join("")}`;

/** Chave de um cargo novo: minúsculas, números e "_", começando por letra, até 36 caracteres. */
export const isValidRoleKey = (key: unknown): key is string => typeof key === "string" && /^[a-z][a-z0-9_]{1,35}$/.test(key);
