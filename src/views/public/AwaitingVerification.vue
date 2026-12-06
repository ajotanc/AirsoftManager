<template>
  <div class="flex items-center justify-center flex-1 bg-exd-bg-muted p-4">
    <div class="bg-exd-bg p-6 shadow-3 rounded-border w-full lg:w-1/3">
      <div class="flex flex-col gap-4 mb-4 text-center">
        <i class="pi pi-envelope text-blue-500 text-6xl"></i>
        <h2 class="text-exd-heading font-bold m-0">Verifique seu E-mail</h2>
        <p class="text-exd-soft m-0">Enviamos um link de confirmação para o seu e-mail. Você precisa verificar sua conta
          para acessar o sistema do time.</p>
      </div>
      <div class="flex flex-col gap-4">
        <Button label="Já verifiquei, fazer login" @click="handleCheck" />
        <Button label="Reenviar e-mail" severity="secondary" text @click="handleResend" :loading="loading" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import { useOperator } from '@/composables/useOperator';

const { authStore } = useOperator();
const router = useRouter();
const toast = useToast();
const loading = ref(false);

const handleCheck = async () => {
  await authStore.logout();
  router.push('/login');
};

const handleResend = async () => {
  loading.value = true;
  try {
    await authStore.resendVerification();
    toast.add({ severity: 'info', summary: 'E-mail enviado', detail: 'Verifique sua caixa de entrada.', life: 3000 });
  } finally {
    loading.value = false;
  }
};
</script>