<template>
  <div class="flex flex-col w-full min-h-screen">
    <Header />
    <Breadcrumb v-if="items.length > 0" :home="home" :model="items"
      :pt="{ itemLink: ({ context }: any) => ({ 'aria-label': context?.item?.icon && !context.item.label ? 'Início' : undefined }) }" />
    <main class="contents">
      <!-- a tela sem título próprio ganha o do menu, só para leitor de tela; as que têm <h1> marcam meta.ownHeading na rota -->
      <h1 v-if="heading && !route.meta.ownHeading" class="sr-only">{{ heading }}</h1>
      <router-view />
    </main>
    <div class="text-center p-4 text-exd-soft text-sm">
      AJOTA {{ year }} &copy; {{ description }}
      <span class="mx-2" aria-hidden="true">·</span>
      <RouterLink to="/privacy" class="inline-block py-1 text-inherit underline underline-offset-[0.2em]">Privacidade</RouterLink>
      <span class="mx-2" aria-hidden="true">·</span>
      <RouterLink to="/terms" class="inline-block py-1 text-inherit underline underline-offset-[0.2em]">Termos</RouterLink>
    </div>
  </div>
</template>

<script lang="ts">
const year = new Date().getFullYear();
const description = import.meta.env.VITE_TITLE;
</script>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { Breadcrumb } from "primevue";

import Header from "@/components/header/Private.vue";
import { navItems, type AppMenuItem } from "@/constants/navigation";

const route = useRoute();
const home = ref<AppMenuItem>({ icon: 'ri-home-2-line', url: '/dashboard' });
const items = ref<AppMenuItem[]>([]);
const heading = computed(() => {
  const label = items.value[items.value.length - 1]?.label;
  return typeof label === "string" ? label : (route.meta.heading as string | undefined);
});

// Função recursiva que busca o caminho completo até a URL alvo
const findBreadcrumbTrail = (
  targetUrl: string,
  menuArray: AppMenuItem[],
  currentTrail: AppMenuItem[] = []
): AppMenuItem[] | undefined => {

  for (const item of menuArray) {
    if (item.url === targetUrl && item.breadcrumb === false) {
      return undefined;
    }
    // Monta o nó atual. Se não tiver URL (menu pai), manda só o label para o PrimeVue não gerar um link clicável vazio.
    const currentItem: AppMenuItem = {
      label: item.label,
      icon: item.icon,
      ...(item.url && { url: item.url })
    };

    // Gera o novo histórico imutável
    const newTrail = [...currentTrail, currentItem];

    // Se bateu com a rota final, retorna o rastro completo
    if (item.url === targetUrl) {
      return newTrail;
    }

    // Se tiver submenus, continua a busca mais a fundo
    if (item.items) {
      const found = findBreadcrumbTrail(targetUrl, item.items as AppMenuItem[], newTrail);
      if (found) return found;
    }
  }

  return undefined;
};

watch(
  () => route.path,
  (newPath) => {
    const trail = findBreadcrumbTrail(newPath, navItems.value);
    items.value = trail ?? [];
  },
  { immediate: true }
);
</script>
