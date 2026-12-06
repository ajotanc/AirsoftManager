<template>
  <Menubar :model="navItems" class="hidden sticky top-0 z-5 md:flex border-0 border-none rounded-none! shadow-3 px-4 py-2">
    <template #start>
      <div class="flex items-center gap-2 mr-6 cursor-pointer" @click="router.push('/dashboard')">
        <img src="/images/exd.webp" :alt="TEAM_NAME" class="h-16">
      </div>
    </template>

    <template #item="{ item, props, hasSubmenu }">
      <template v-if="item.url && !item.disabled">
        <a v-if="isExternal(item.url)" :href="item.url" target="_blank" v-bind="props.action" class="no-underline">
          <i :class="item.icon" class="mr-2" />
          <span>{{ item.label }}</span>
          <i class="ri-external-link-line ml-auto opacity-50" />
        </a>

        <router-link v-else :to="item.url" v-slot="{ href, navigate, isActive }" custom>
          <a :href="href" v-bind="props.action" @click="navigate" :class="{ 'text-blue-500 font-bold': isActive }"
            class="no-underline">
            <i :class="item.icon" />
            <span>{{ item.label }}</span>
          </a>
        </router-link>
      </template>

      <a v-else v-bind="props.action" :class="{ 'opacity-50 cursor-not-allowed pointer-events-none': item.disabled }"
        class="flex items-center no-underline">
        <i :class="item.icon" />
        <span>{{ item.label }}</span>
        <span v-if="hasSubmenu" class="pi pi-angle-down ml-auto" />
      </a>
    </template>

    <template #end>
      <ProgressBar v-if="navigating" mode="indeterminate" aria-label="Carregando a tela" :pt="loadingPt"
        class="absolute! bottom-0 inset-x-0 h-px rounded-none!" />
      <div class="flex items-center gap-4" v-if="authStore.operator">
        <div class="flex flex-col items-end">
          <span class="text-sm font-bold text-exd-heading">{{ authStore.operator.codename }}</span>
          <span class="text-xs text-exd-muted">{{ authStore.roleName(authStore.operator.role) }}</span>
        </div>
        <Avatar :image="authStore.operator.avatar" :icon="!authStore.operator.avatar ? 'pi pi-user' : undefined"
          shape="circle" size="large" @click="toggleUserMenu" class="cursor-pointer" />
        <Menu ref="userMenu" :model="userMenuItems" :popup="true" />
      </div>
    </template>
  </Menubar>

  <div
    class="md:hidden sticky top-0 z-5 bg-gray-50 flex items-center justify-between p-2 border-b border-exd-border">
    <img src="/images/exd.webp" :alt="TEAM_NAME" class="h-12" @click="router.push('/dashboard')">
    <Button icon="pi pi-bars" aria-label="Abrir menu" @click="visible = true" severity="secondary" text />
    <ProgressBar v-if="navigating" mode="indeterminate" aria-label="Carregando a tela" :pt="loadingPt"
      class="absolute! -bottom-px inset-x-0 h-px rounded-none!" />
  </div>

  <Drawer v-model:visible="visible" header="Menu" :closable="true" :block-scroll="true">
    <template #container="{ closeCallback }">
      <div class="flex flex-col h-full pt-6">
        <div class="flex items-center justify-between p-4 shrink-0">
          <span class="inline-flex items-center">
            <img src="/images/exd.webp" :alt="TEAM_NAME" class="h-12">
            <span class="font-bold text-xl uppercase text-exd-heading ml-2">{{ TEAM_NAME }}</span>
          </span>
          <Button type="button" @click="closeCallback" icon="pi pi-times" aria-label="Fechar menu" rounded text severity="secondary"></Button>
        </div>

        <div class="overflow-y-auto mt-2">
          <ul class="list-none p-4 m-0">
            <li v-for="item in navItems" :key="item.name">
              <template v-if="item.visible">
                <template v-if="item.url && !item.disabled">
                  <a v-if="isExternal(item.url)" :href="item.url" target="_blank" v-ripple
                    class="flex items-center cursor-pointer p-2 rounded-border text-exd-text hover:bg-exd-surface no-underline">
                    <i :class="[item.icon, 'mr-2 text-xl']"></i>
                    <span class="font-medium">{{ item.label }}</span>
                    <i class="ri-external-link-line ml-auto opacity-50" />
                  </a>
                  <router-link v-else :to="item.url" @click="visible = false" v-slot="{ isActive }"
                    class="no-underline">
                    <a v-ripple
                      class="flex items-center cursor-pointer p-2 rounded-border hover:bg-exd-surface"
                      :class="isActive ? 'bg-exd-accent-soft text-exd-accent font-bold' : 'text-exd-text'">
                      <i :class="[item.icon, 'mr-2 text-xl']"></i>
                      <span class="font-medium">{{ item.label }}</span>
                    </a>
                  </router-link>
                </template>

                <div v-else class="mt-4">
                  <span class="text-xs font-bold text-exd-muted uppercase px-4" :class="{ 'opacity-50': item.disabled }">
                    {{ item.label }}
                  </span>
                  <ul class="list-none p-0 m-0">
                    <li v-for="sub in item.items" :key="sub.name">
                      <template v-if="sub.url && !sub.disabled">
                        <a v-if="isExternal(sub.url)" :href="sub.url" target="_blank" v-ripple
                          class="flex items-center cursor-pointer p-2 pl-6 rounded-border text-exd-text hover:bg-exd-surface no-underline">
                          <i :class="[sub.icon, 'mr-2']"></i>
                          <span>{{ sub.label }}</span>
                          <i class="ri-external-link-line ml-auto opacity-50" />
                        </a>
                        <router-link v-else :to="sub.url" @click="visible = false" v-slot="{ isActive }"
                          class="no-underline">
                          <a v-ripple
                            class="flex items-center cursor-pointer p-2 pl-6 rounded-border text-exd-text hover:bg-exd-surface">
                            <i :class="[sub.icon, 'mr-2']"></i>
                            <span :class="{ 'text-exd-accent font-bold': isActive }">{{ sub.label }}</span>
                          </a>
                        </router-link>
                      </template>
                      <div v-else-if="sub.items" class="mt-2">
                        <span class="text-xs font-semibold text-surface-400 uppercase pl-6 block mb-1">
                          {{ sub.label }}
                        </span>
                        <ul class="list-none p-0 m-0">
                          <li v-for="child in sub.items" :key="child.name">
                            <template v-if="child.url">
                              <a v-if="isExternal(child.url)" :href="child.url" target="_blank" v-ripple
                                class="flex items-center cursor-pointer p-2 pl-8 rounded-border text-exd-text hover:bg-exd-surface no-underline">
                                <i :class="[child.icon, 'mr-2 text-sm']"></i>
                                <span>{{ child.label }}</span>
                                <i class="ri-external-link-line ml-auto opacity-50" />
                              </a>
                              <router-link v-else :to="child.url" @click="visible = false" v-slot="{ isActive }"
                                class="no-underline">
                                <a v-ripple
                                  class="flex items-center cursor-pointer p-2 pl-8 rounded-border text-exd-text hover:bg-exd-surface">
                                  <i :class="[child.icon, 'mr-2 text-sm']"></i>
                                  <span :class="{ 'text-exd-accent font-bold': isActive }">{{ child.label }}</span>
                                </a>
                              </router-link>
                            </template>
                          </li>
                        </ul>
                      </div>
                    </li>
                  </ul>
                </div>
              </template>
            </li>
          </ul>
        </div>

        <div class="mt-auto border-t border-exd-border p-2" v-if="authStore.operator">
          <div class="flex items-center gap-4 rounded-border hover:bg-exd-surface cursor-pointer p-2"
            @click="router.push('/profile'); visible = false">
            <Avatar :image="authStore.operator.avatar" :icon="!authStore.operator.avatar ? 'pi pi-user' : undefined"
              shape="circle" size="large" />
            <div class="flex flex-col flex-1">
              <span class="font-bold text-sm text-exd-heading">{{ authStore.operator.codename }}</span>
              <span class="text-xs text-exd-muted">{{ authStore.roleName(authStore.operator.role) }}</span>
            </div>
            <Button icon="pi pi-sign-out" aria-label="Sair" text rounded severity="danger" @click.stop="handleLogout" />
          </div>
        </div>
      </div>
    </template>
  </Drawer>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Avatar from "primevue/avatar";
import { TEAM_NAME } from "@/constants/airsoft";
import { useOperator } from "@/composables/useOperator";
import { navItems, userMenuItems, handleLogout } from "@/constants/navigation";
import router, { navigating } from '@/router';

// sem bordas arredondadas (a trilha e a barra)
const loadingPt = { value: { class: 'rounded-none!' } };

const { authStore } = useOperator();

const visible = ref(false);
const userMenu = ref();

const toggleUserMenu = (event: Event) => {
  userMenu.value.toggle(event);
};

// FUNÇÃO PARA VERIFICAR SE O LINK É EXTERNO
const isExternal = (url?: string) => url?.startsWith('http');
</script>

<style scoped>
:deep(.p-menubar-submenu) {
  margin-top: 15px !important;
  border-radius: 12px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
  border: 1px solid var(--surface-border);
}

:deep(.p-menubar-item-link) {
  border-radius: 8px;
  margin: 0 2px;
}
</style>
