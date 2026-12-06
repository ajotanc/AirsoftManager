import type { MenuItem } from "primevue/menuitem";
import router from "@/router";
import { useAuthStore } from "@/stores/auth";
import { openPage } from "@/functions/utils";

const authStore = useAuthStore();

export interface AppMenuItem extends MenuItem {
  breadcrumb?: boolean;
  items?: AppMenuItem[];
}

export const navItems = computed<AppMenuItem[]>(() => {
  // calculado a cada avaliação: o menu reage ao login e à ativação do operador
  const disabled = !authStore.isActiveOperator;

  return [
  {
    label: "Dashboard",
    icon: "ri-home-2-line",
    url: "/dashboard",
    breadcrumb: false,
  },
  {
    label: "Equipamentos",
    icon: "ri-suitcase-2-line",
    visible: authStore.isAuthenticated,
    items: [
      {
        label: "Arsenal",
        icon: "ri-sword-line",
        url: "/arsenal",
        disabled: authStore.isArsenalLocked
      },
      {
        label: "Loadout",
        icon: "ri-t-shirt-2-line",
        url: "/loadout",
        visible: !authStore.isVisitor,
        disabled: authStore.isLoadoutLocked
      },
      {
        label: "Veiculos",
        icon: "ri-car-line",
        url: "/vehicles",
        visible: !authStore.isVisitor,
        disabled
      },
    ],
  },
  {
    label: "Games",
    icon: "ri-gamepad-line",
    visible: authStore.isAuthenticated,
    items: [
      { label: "Conquistas", icon: "ri-medal-line", url: "/game/badges", disabled },
      { label: "Ratings", icon: "ri-bookmark-3-line", url: "/game/ratings", disabled },
      { label: "Carteira", icon: "ri-id-card-line", url: "/game/card", disabled, visible: !authStore.isVisitor },
      { label: "Player Card", icon: "ri-shield-user-line", url: "/game/player-card", disabled },
    ],
  },
  {
    label: "Administrativo",
    icon: "ri-briefcase-line",
    visible: !authStore.isVisitor,
    items: [
      { label: "Cronograma", icon: "ri-calendar-schedule-line", url: "/administrative/schedules", disabled },
      { label: "Escola", icon: "ri-graduation-cap-line", url: "/administrative/school", disabled, visible: authStore.can("school.view") },
      {
        label: "Financeiro",
        icon: "ri-bank-line",
        items: [
          { label: "Pagamentos", icon: "ri-wallet-line", url: "/administrative/finance/payments", disabled: !authStore.canAccessFinance },
          { label: "Transparência", icon: "ri-auction-line", url: "/administrative/finance/cashflow", disabled },
        ],
      },
    ]
  },
  {
    label: "Gestão",
    icon: "ri-briefcase-4-line",
    visible: authStore.canManage,
    items: [
      { label: "Operadores", icon: "ri-group-line", url: "/management/operators", visible: authStore.can("operators.view") },
      { label: "Eventos", icon: "ri-calendar-event-line", url: "/management/events", visible: authStore.canAny(["events.view", "events.manage"]) },
      { label: "Torneios", icon: "ri-trophy-line", url: "/management/tournaments", visible: authStore.can("tournaments.manage") },
      { label: "Aniversariantes", icon: "ri-cake-2-line", url: "/management/birthdays", visible: authStore.can("birthdays.view") },
      { label: "Convidados", icon: "ri-group-3-line", url: "/management/guests", visible: authStore.can("guests.manage") },
      { label: "Cronograma", icon: "ri-calendar-schedule-line", url: "/management/schedules", visible: authStore.can("schedules.manage") },
      {
        label: "Financeiro",
        icon: "ri-bank-line",
        visible: authStore.can("finance.manage"),
        items: [
          { label: "Pagamentos", icon: "ri-wallet-line", url: "/management/finance/payments" },
          { label: "Metas", icon: "ri-gift-line", url: "/management/finance/goals" },
          { label: "Benefícios", icon: "ri-medal-line", url: "/management/finance/benefits" },
          { label: "Caixa", icon: "ri-exchange-funds-line", url: "/management/finance/cashflow" },
        ],
      },
      {
        label: "Armaria",
        icon: "ri-sword-line",
        visible: authStore.can("armory.manage"),
        items: [
          { label: "Manutenção", icon: "ri-hammer-line", url: "/management/armory/maintenance" },
        ]
      },
      { label: "Configurações", icon: "ri-settings-4-line", url: "/management/settings", visible: authStore.can("settings.manage") },
    ],
  },
  {
    key: "help",
    label: "Ajuda",
    icon: "ri-question-line",
    visible: authStore.isAuthenticated,
    items: [
      { label: "Código de Conduta", icon: "ri-file-pdf-2-line", url: "https://docs.google.com/document/d/1xHYJ2ykv0pmuz9YVpoaHdn_Yw8j2y0exFLa204OKyRU/preview", key: "code-of-conduct" },
      { label: "Regime Disciplinar", icon: "ri-file-pdf-2-line", url: "https://docs.google.com/document/d/1tKmugjzNvw2xJmgRGn7Av9M5LXu7emk0VGey_BuHtQw/preview", key: "disciplinary-regime" },
      {
        key: "links",
        label: "Links",
        icon: "ri-link",
        items: [
          {
            key: "courses",
            label: "Cursos",
            icon: "ri-graduation-cap-line",
            url: "https://drive.google.com/drive/folders/1p3iEL5luK2QF7wT7DxRhqJOW_v1UwzNO?usp=sharing"
          },
          {
            label: "Equipamentos",
            icon: "ri-file-excel-2-line",
            url: "https://docs.google.com/spreadsheets/d/1DaZQZVTGFtRX9wUaXwXqKtHkJQch_Sy2jtnS9oLlANU/edit?usp=sharing"
          },
          {
            key: "radio-communication",
            label: "Configuração de Rádio",
            icon: "ri-radio-2-line",
            url: "https://docs.google.com/document/d/1q2mNTuXd2M0yne7-yrc40CastBpdez9qApl5hzqDNlE/preview",
          },
        ]
      },
      {
        key: "manuals",
        label: "Manuais",
        icon: "ri-booklet-line",
        items: [
          {
            label: "FTA Brasil",
            category: "fta",
            description: "Esta avaliação valida o conhecimento do Manual do Operador FTA Brasil 2025, que adota o compêndio S.A.R. como base dos eventos. Abrange comprometimento pessoal, normas de conduta e a Portaria 002 do COLOG (2010), além dos pontos de extrema atenção: veículos, drones, eventos noturnos, uso de speedloaders, espionagem, interrogatórios, rendição, tiros proibidos, janelas de remuniciamento, e a autoridade dos inspetores e rangers em campo.",
            icon: "ri-shield-flash-line",
            url: "https://drive.google.com/file/d/1RLnEKGevGGdlZ09-EGpe4T73x1IWuHIK/view"
          },
          {
            label: "SAR",
            category: "sar",
            description: "Esta avaliação valida o conhecimento do manual S.A.R. (Simulação de Ação Real), versão 2026.2, a modalidade que aproxima o jogo da realidade com regras próprias de eliminação. Abrange regras de conduta, equipamentos e loadouts, manejo de munição, as classes (Assalto, SAW, Sniper e DMR), combate, incapacitações e ferimentos críticos, especialistas (médico, armeiro, engenheiro de combate, navegador e comunicador), granadas, minas e pirotecnia, armas secundárias, escudos, drones e fim de jogo.",
            icon: "ri-shield-cross-line",
            url: "https://drive.google.com/file/d/1vUw46NY6prJTZi70Enbtv77ck1pM-dAY/view"
          },
          {
            label: "RESCOM",
            category: "rescom",
            description: "Esta avaliação valida o conhecimento das Regras de Simulação de Combate (RESCOM), o manual da FBDA, a Federação Baiana Desportiva de Airsoft, usado nos treinos e jogos da federação. Abrange segurança e legislação, fardamento (load-out) e o que é proibido vestir, categorias de armas por potência e cadência, equipamentos e acessórios, procedimentos em combate, cura e ferido crítico, auto cura e a súmula do jogo.",
            icon: "ri-shield-star-line",
            url: "https://drive.google.com/file/d/18ng3NR6r6NOQ57MGPQ2V0XZy1rnxvu4U/view"
          },
        ],
      },
    ]
  },
  ];
});

export const userMenuItems = computed(() => [
  {
    label: "Conta",
    items: [
      { label: "Perfil", icon: "ri-user-line", command: () => router.push("/profile") },
      { label: "Sair", icon: "ri-logout-box-r-line", command: handleLogout },
    ],
  },
]);

export const handleLogout = async () => {
  await authStore.logout();
  router.push("/");
};

/**
 * Busca um item do menu por chave. Se o item tiver sub-itens (items), retorna a lista AppMenuItem[].
 * Caso contrário, retorna o próprio objeto AppMenuItem (ou [] se não encontrar).
 * @param key Chave identificadora do item
 * @param items Lista de itens onde buscar (por padrão navItems.value)
 * @returns AppMenuItem | AppMenuItem[]
 */
export const findNavItemByKey = (
  key?: string,
  items: AppMenuItem[] = navItems.value
): AppMenuItem[] => {
  if (!key) return [];

  for (const item of items) {
    if (item.key === key) {
      return item.items?.length ? item.items : [item];
    }

    if (item.items?.length) {
      const found = findNavItemByKey(key, item.items);
      if (found.length > 0) {
        return found;
      }
    }
  }

  return [];
};

/**
 * Busca um item do menu pela sua chave (key) e abre a página ou URL associada.
 * @param key Chave do item do menu
 * @returns void
 */
export const openLink = (key: string) => {
  const [item] = findNavItemByKey(key);
  if (item?.url) openPage(item.url);
};
