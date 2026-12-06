import { ref } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import type { Capability } from "@/constants/permissions";
import { useOperator } from "@/composables/useOperator";
import { checkRegistrationPeriod } from "@/functions/utils";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/",
      component: () => import("../layout/Public.vue"),
      children: [
        { path: "", component: () => import("../views/public/Home.vue") },
        { path: "login", component: () => import("../views/public/Login.vue") },
        { path: "privacy", component: () => import("../views/public/Privacy.vue"), meta: { title: "Política de Privacidade" } },
        { path: "terms", component: () => import("../views/public/Terms.vue"), meta: { title: "Termos de Uso" } },
        {
          path: "register",
          component: () => import("../views/public/Register.vue"),
          props: () => ({
            role: "recruit",
          }),
        },
        {
          path: "visitor-registration",
          component: () => import("../views/public/Register.vue"), // Certifique-se que o caminho está correto
          props: () => ({
            role: "visitor",
          }),
        },
        {
          path: "verify-email",
          component: () => import("../views/public/VerifyEmail.vue"),
        },
        {
          path: "awaiting-verification",
          component: () => import("../views/public/AwaitingVerification.vue"),
        },
        {
          path: "forgot-password",
          component: () => import("../views/public/ForgotPassword.vue"),
        },
        {
          path: "reset-password",
          component: () => import("../views/public/ResetPassword.vue"),
        },
      ],
    },
    {
      path: "/",
      component: () => import("../layout/Private.vue"),
      meta: { requiresAuth: true },
      children: [
        {
          path: "dashboard",
          component: () => import("../views/private/Dashboard.vue"),
          meta: { heading: "Painel" },
        },
        {
          path: "profile",
          component: () => import("../views/private/Profile.vue"),
          meta: { heading: "Perfil" },
        },
        {
          path: "arsenal",
          component: () => import("../views/private/Arsenal.vue"),
        },
        {
          path: "loadout",
          component: () => import("../views/private/Loadout.vue"),
        },
        {
          path: "vehicles",
          component: () => import("../views/private/Vehicle.vue"),
        },
        {
          path: "game",
          children: [
            {
              path: "badges",
              component: () => import("../views/private/games/Badges.vue"),
            },
            {
              path: "ratings",
              component: () => import("../views/private/games/Ratings.vue"),
            },
            {
              path: "player-card",
              component: () => import("../views/private/games/PlayerCard.vue"),
            },
            {
              path: "card",
              component: () => import("../views/private/games/Card.vue"),
            },
          ]
        },
        {
          path: "administrative",
          children: [
            {
              path: "schedules",
              component: () => import("../views/private/Schedules.vue"),
            },
            {
              path: "school",
              component: () => import("../views/private/school/Dashboard.vue"),
              meta: { ownHeading: true },
            },
            {
              path: "school/quiz/:category/:id?",
              name: "school-quiz",
              component: () => import("../views/private/school/Quiz.vue"),
            },
            {
              path: "school/recovery",
              component: () => import("../views/private/school/Recovery.vue"),
            },
            {
              path: "finance",
              children: [
                {
                  path: "payments",
                  component: () => import("../views/private/finance/Payments.vue"),
                },
                {
                  path: "cashflow",
                  component: () => import("../views/private/finance/FinancialTransparency.vue"),
                  meta: { ownHeading: true },
                },
              ]
            }
          ]
        },
        {
          path: "operator/:username",
          component: () => import("../views/private/Operator.vue"),
        },
        {
          path: "events/:id",
          component: () => import("../views/private/EventDetails.vue"),
        },
        {
          path: "tournament/:id",
          name: "tournament-details",
          component: () => import("../views/private/Tournament.vue"),
        },
        {
          path: "/happy-birthday/:id",
          name: "happy-birthday",
          component: () => import("../views/private/HappyBirthday.vue"),
        },
        {
          path: "/verify/operator/:id",
          component: () => import("../views/public/VerifyOperator.vue"),
          meta: { can: ["operators.personal_data"] },
        },
        {
          path: "management",
          children: [
            {
              path: "settings",
              component: () => import("../views/admin/Settings.vue"),
              meta: { can: ["settings.manage"], ownHeading: true },
            },
            {
              path: "operators",
              component: () => import("../views/admin/Operators.vue"),
              meta: { can: ["operators.view"] },
            },
            {
              path: "events",
              component: () => import("../views/admin/Events.vue"),
              meta: { can: ["events.view", "events.manage"] },
            },
            {
              path: "tournaments",
              component: () => import("../views/admin/Tournaments.vue"),
              meta: { can: ["tournaments.manage"] },
            },
            {
              path: "birthdays",
              component: () => import("../views/admin/Birthdays.vue"),
              meta: { can: ["birthdays.view"] },
            },
            {
              path: "guests",
              component: () => import("../views/admin/Guests.vue"),
              meta: { can: ["guests.manage"] },
            },
            {
              path: "schedules",
              component: () => import("../views/admin/Schedules.vue"),
              meta: { can: ["schedules.manage"] },
            },
            {
              path: "finance",
              meta: { can: ["finance.manage"] },
              children: [
                {
                  path: "payments",
                  component: () => import("../views/private/finance/Payments.vue"),
                },
                {
                  path: "goals",
                  component: () => import("../views/admin/finance/Goals.vue"),
                },
                {
                  path: "benefits",
                  component: () => import("../views/admin/finance/Benefits.vue"),
                },
                {
                  path: "cashflow",
                  component: () => import("../views/admin/finance/Cashflow.vue"),
                },
              ]
            },
            {
              path: "armory",
              meta: { can: ["armory.manage"] },
              children: [
                {
                  path: "maintenance",
                  component: () => import("../views/admin/Maintenance.vue"),
                },
              ]
            }
          ]
        },
      ],
    },
    {
      path: "/verify/weapon/:id",
      component: () => import("../views/public/VerifyWeapon.vue"),
      meta: {
        isPublic: true,
        layout: "blank",
      },
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    } else {
      return { top: 0, behavior: 'smooth' };
    }
  },
});

// barra de carregamento: o guard abaixo espera o servidor, e sem ela a tela parece travada (só aparece se passar de 250ms)
export const navigating = ref(false);
let navigatingTimer: ReturnType<typeof setTimeout>;
const stopNavigating = () => { clearTimeout(navigatingTimer); navigating.value = false; };
router.beforeEach(() => { clearTimeout(navigatingTimer); navigatingTimer = setTimeout(() => (navigating.value = true), 250); });
router.afterEach(stopNavigating);
router.onError(stopNavigating);

router.beforeEach(async (to, _, next) => {
  const { authStore } = useOperator();

  if (authStore.loading) {
    await authStore.init();
  }

  const {
    user,
    isAuthenticated,
    isProfileComplete,
    isActiveOperator,
    isRecruit,
    isVisitor,
    hasArsenal,
    hasLoadout
  } = authStore;

  if (to.path === '/register' && !checkRegistrationPeriod()) {
    return next("/");
  }

  // 2. Proteção Geral (Auth e E-mail)
  if (to.meta.requiresAuth) {
    if (!user) return next("/login");
    if (!user.emailVerification && to.path !== "/awaiting-verification") {
      return next("/awaiting-verification");
    }
  }

  // Rotas de gestão: exige ao menos uma das capacidades (meta.can, herdado do grupo). Só UX; a barreira real é o Appwrite.
  const required = to.matched.flatMap((r) => (r.meta.can as Capability[] | undefined) ?? []);
  if (required.length && !authStore.canAny(required)) {
    return next("/dashboard");
  }

  // 3. Redirecionamento de Logados
  if (isAuthenticated && ["/login", "/register", "/visitor-registration", "visitor-registration", "/"].includes(to.path)) {
    if (user && !user.emailVerification) {
      return next("/awaiting-verification");
    }

    if (isVisitor) {
      if (!isProfileComplete) return next("/profile");
      if (!hasArsenal) return next("/arsenal");
      return next("/dashboard");
    }

    if (isRecruit || (!isRecruit && isActiveOperator)) {
      if (!isProfileComplete) return next("/profile");
      if (!hasArsenal) return next("/arsenal");
      if (!hasLoadout) return next("/loadout");
      if (authStore.hasExcessivePendingPayments) return next("/administrative/finance/payments");
      if (authStore.isSchoolLocked) return next("/administrative/school/recovery");
      return next("/dashboard");
    }

    return next("/dashboard");
  }

  // 4. REGRAS ESPECÍFICAS PARA VISITANTES
  if (isAuthenticated && isVisitor && user?.emailVerification) {
    // PASSO 1: Perfil
    if (!isProfileComplete && to.path !== "/profile") {
      return next("/profile");
    }

    // PASSO 2: Arsenal Obrigatório para Visitante também
    if (isProfileComplete && !hasArsenal && to.path !== "/arsenal") {
      return next("/arsenal");
    }

    const isRestricted =
      to.path.startsWith('/management') ||
      to.path.startsWith('/administrative') ||
      ["/loadout", "/vehicles"].includes(to.path);

    if (isRestricted) {
      return next("/dashboard");
    }

    return next();
  }

  // 5. FLUXO OBRIGATÓRIO DE CADASTRO (Operadores/Recrutas)
  if (isAuthenticated && to.meta.requiresAuth && !isVisitor && user?.emailVerification) {
    if (isRecruit || (!isRecruit && isActiveOperator)) {
      if (!isProfileComplete && to.path !== "/profile") return next("/profile");

      if (isProfileComplete && !hasArsenal && to.path !== "/arsenal") {
        return next("/arsenal");
      }

      if (isProfileComplete && hasArsenal && !hasLoadout && to.path !== "/loadout") {
        return next("/loadout");
      }

      if (authStore.hasExcessivePendingPayments) {
        const FINANCE_PATH = "/administrative/finance/payments";
        if (to.path !== FINANCE_PATH) {
          return next(FINANCE_PATH);
        }
      }

      if (authStore.isSchoolLocked) {
        const RECOVERY_PATH = "/administrative/school/recovery";
        if (to.path !== RECOVERY_PATH) {
          return next(RECOVERY_PATH);
        }
      }
    }
  }

  next();
});

const defaultTitle = document.title;

// título por página: "Política de Privacidade - Equipe"; páginas sem título mantêm o do index.html
router.afterEach((to) => {
  const title = to.meta.title as string | undefined;
  document.title = title ? `${title} - ${defaultTitle}` : defaultTitle;
});

export default router;
