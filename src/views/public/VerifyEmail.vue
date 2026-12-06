<template>
  <div class="flex items-center justify-center flex-1 bg-exd-bg-muted p-4">
    <div class="bg-exd-bg p-6 shadow-3 rounded-border w-full lg:w-1/3">
      <div class="flex flex-col items-center gap-4 text-center">
        <img src="/images/exd.webp" alt="Êxodo Airsoft" class="w-24 h-24" />
        <h2 class="text-exd-heading font-bold m-0">Verificação de E-mail</h2>

        <div v-if="state === 'loading'" class="w-full flex flex-col items-center gap-4">
          <ProgressSpinner class="w-12 h-12" strokeWidth="4" />
          <p class="m-0 text-exd-text">Validando sua credencial...</p>
        </div>

        <div v-if="state === 'success'" class="w-full flex flex-col items-center gap-4">
          <i class="pi pi-check-circle text-green-500 text-6xl"></i>
          <div class="flex flex-col">
            <p class="m-0 text-exd-heading font-bold text-lg">E-mail verificado com sucesso!</p>
            <p class="m-0 mt-1 text-exd-soft">Agora você tem acesso ao sistema do time.</p>
          </div>
          <Button label="Dashboard" class="w-full mt-2" @click="router.push('/dashboard')" />
        </div>

        <div v-if="state === 'error'" class="w-full flex flex-col items-center gap-4">
          <i class="pi pi-times-circle text-red-500 text-6xl"></i>
          <div class="flex flex-col">
            <p class="m-0 text-exd-heading font-bold text-lg">Falha na verificação</p>
            <p class="m-0 mt-1 text-exd-soft">Link de verificação inválido.</p>
          </div>
          <Button label="Tentar Novamente" class="w-full" @click="router.push('/login')" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import ProgressSpinner from 'primevue/progressspinner';
import { account } from '@/services/appwrite';
import { useOperator } from '@/composables/useOperator';

const route = useRoute();
const router = useRouter();
const { authStore } = useOperator();


type VerificationState = 'loading' | 'success' | 'error';
const state = ref<VerificationState>('loading');

onMounted(async () => {
  const userId = route.query.userId as string;
  const secret = route.query.secret as string;

  if (!userId || !secret) {
    state.value = 'error';
    return;
  }

  try {
    await account.updateEmailVerification({ userId, secret });
    await authStore.init();

    state.value = 'success';
  } catch (error) {
    state.value = 'error';
  }
});
</script>