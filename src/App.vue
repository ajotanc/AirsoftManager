<template>
  <Toast :breakpoints="{ '512px': { width: '92vw', left: '4vw', right: '4vw' } }" />
  <ConfirmDialog :style="{ width: '360px' }"></ConfirmDialog>
  <router-view :key="$route.fullPath" />
</template>

<script setup lang="ts">
import { useToast } from 'primevue';
import { TEAM_NAME } from './constants/airsoft';
import { usePush } from './composables/usePush';
import { useAuthStore } from './stores/auth';

const toast = useToast();
const authStore = useAuthStore();
const { askOnEntry } = usePush();

// os avisos são só para quem está ativo
watch(() => authStore.isAuthenticated && authStore.isActiveOperator, (active) => {
  if (active) askOnEntry();
}, { immediate: true });

onMounted(() => {
  if (localStorage.getItem('pwa_updated')) {
    toast.add({
      severity: 'secondary',
      summary: 'Atualizado!',
      detail: `Nova versão do ${TEAM_NAME} ativa.`,
      life: 3000
    });

    localStorage.removeItem('pwa_updated');
  }
});
</script>