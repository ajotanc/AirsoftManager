import { createApp } from "vue";
import { createPinia } from "pinia";
import {
  VueQueryPlugin,
  type VueQueryPluginOptions,
} from "@tanstack/vue-query";

import App from "./App.vue";
import router from "./router";
import PrimeVue from "primevue/config";
import ToastService from "primevue/toastservice";
import Tooltip from "primevue/tooltip";
import ConfirmationService from "primevue/confirmationservice";
import { registerSW } from "virtual:pwa-register";
import StyleClass from "primevue/styleclass";
import Ripple from "primevue/ripple";
import dayjs from "dayjs";

import { useOperator } from "@/composables/useOperator";
import { useSettingsStore } from "@/stores/settings";

import ExodoPreset from "./theme/exodo-preset";

import "@fontsource-variable/google-sans-flex/full.css";
import "./style.css";

import "remixicon/fonts/remixicon.css";
import 'leaflet/dist/leaflet.css';

import "dayjs/locale/pt-br";

dayjs.locale("pt-br");

const app = createApp(App);
const pinia = createPinia();

registerSW({
  immediate: true,
  onRegistered(r) {
    if (r) {
      setInterval(
        () => {
          console.log("Verificando atualizações no servidor...");
          r.update();
        },
        10 * 60 * 1000,
      );
    }
  },
  onNeedRefresh() {
    location.reload();
  },
});

app.use(pinia);
app.use(router);
app.use(ToastService);
app.use(ConfirmationService);

app.use(PrimeVue, {
  // Acessibilidade: avatar é decorativo (o nome vem ao lado); itens ocultos do carrossel não recebem foco;
  // nome acessível dos seletores de mês/ano do calendário vira o texto visível.
  pt: {
    avatar: { image: { alt: "" } },
    // título da coluna em cada célula: no celular a tabela vira cartões e o CSS mostra o título ao lado do valor
    column: { bodyCell: ({ props }: any) => ({ "data-label": props.header }) },
    carousel: { item: ({ context }: any) => (context?.active ? {} : { inert: "" }) },
    // span do dia não tem papel: aria-selected é inválido nele, então vira botão com aria-pressed
    datepicker: { day: ({ context }: any) => ({ role: "button", "aria-selected": undefined, "aria-pressed": context?.selected ? "true" : "false" }), selectMonth: { "aria-label": undefined }, selectYear: { "aria-label": undefined } },
  },
  theme: {
    preset: ExodoPreset,
    options: {
      darkModeSelector: false,
      cssLayer: { name: "primevue", order: "theme, base, primevue, components, utilities" },
    },
  },
  locale: {
    dayNames: [
      "Domingo",
      "Segunda",
      "Terça",
      "Quarta",
      "Quinta",
      "Sexta",
      "Sábado",
    ],
    dayNamesShort: ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"],
    dayNamesMin: ["D", "S", "T", "Q", "Q", "S", "S"],
    monthNames: [
      "Janeiro",
      "Fevereiro",
      "Março",
      "Abril",
      "Maio",
      "Junho",
      "Julho",
      "Agosto",
      "Setembro",
      "Outubro",
      "Novembro",
      "Dezembro",
    ],
    monthNamesShort: [
      "Jan",
      "Fev",
      "Mar",
      "Abr",
      "Mai",
      "Jun",
      "Jul",
      "Ago",
      "Set",
      "Out",
      "Nov",
      "Dez",
    ],
    today: "Hoje",
    clear: "Limpar",
    dateFormat: "dd/mm/yy",
    firstDayOfWeek: 0,
  },
});

app.directive("tooltip", Tooltip);

const { authStore } = useOperator();
const settingsStore = useSettingsStore();

authStore.init().finally(() => {
  console.log("Auth inicializado com sucesso.");
  settingsStore.init().then(() => {
    console.log("Configurações carregadas com sucesso.");
  });
});

app.directive("styleclass", StyleClass);
app.directive("ripple", Ripple);

app.directive("asterisk", {
  mounted(el, binding) {
    const schema = binding.value;
    if (!schema || !schema.shape) return;

    const shapes = schema.shape;
    const labels = el.querySelectorAll("label");

    labels.forEach((label: HTMLLabelElement) => {
      const container = label.closest(".p-formfield");
      if (!container) return;

      const input = container.querySelector(
        "input[name], select[name], textarea[name]",
      ) as HTMLInputElement;

      const fieldName = input ? input.name : label.htmlFor;

      if (fieldName && shapes[fieldName]) {
        const fieldSchema = shapes[fieldName];

        const isOptional = fieldSchema.safeParse(undefined).success;
        const isRequired = !isOptional;

        if (isRequired && !label.querySelector(".auto-asterisk")) {
          const star = document.createElement("span");
          star.innerText = "*";
          star.classList.add("auto-asterisk", "pl-[0.15rem]", "text-red-500", "font-bold");
          label.appendChild(star);
        }
      }
    });
  },
});

const vueQueryOptions: VueQueryPluginOptions = {
  queryClientConfig: {
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // Os dados ficam "frescos" por 5 minutos (não bate na API)
        gcTime: 1000 * 60 * 15, // Mantém no cache (lixo) por 15 minutos
        refetchOnWindowFocus: false, // Evita requisição ao focar na aba do navegador
        retry: 1, // Se der erro na rede (comum no mato no Airsoft), tenta só mais 1 vez
      },
    },
  },
};

app.use(VueQueryPlugin, vueQueryOptions);

app.mount("#app");
