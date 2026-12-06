<template>
  <div class="flex items-center justify-center flex-1 bg-exd-bg-muted p-4">
    <div class="bg-exd-bg p-6 shadow-3 rounded-border w-full lg:w-1/3">
      <div class="text-center mb-4">
        <div class="text-exd-heading text-3xl font-bold uppercase">ALTERAR SENHA</div>
        <span class="text-sm italic m-0">Mantenha seu perfil seguro e operacional.</span>
      </div>

      <Form v-slot="$form" :resolver="resolver" :initialValues="initialValues" @submit="handleSubmit"
        class="flex flex-col gap-4">
        <div class="flex flex-col gap-2">
          <FloatLabel variant="in">
            <Password inputId="password" name="password" autocomplete="new-password" :feedback="false" toggleMask class="w-full" fluid />
            <label for="password">Senha</label>
          </FloatLabel>
          <template v-if="$form.password?.invalid">
            <Message v-for="(error, index) of $form.password.errors" :key="index" severity="error" size="small"
              variant="simple">{{ error.message }}</Message>
          </template>
        </div>

        <div class="flex flex-col gap-2">
          <Button type="submit" label="Salvar" :loading="loading" class="w-full" />
        </div>
      </Form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import type { FormSubmitEvent } from '@primevue/forms';
import { zodResolver } from '@primevue/forms/resolvers/zod';
import z from 'zod';
import { useOperator } from '@/composables/useOperator';
import { passwordErrorMessage } from '@/functions/passwordError';

const route = useRoute();
const router = useRouter();
const { authStore } = useOperator();
const toast = useToast();

const loading = ref(false);
const initialValues = ref({
  password: "",
});


const resolver = zodResolver(
  z.object({
    password: z
      .string()
      .min(8, { error: "A senha deve ter no mínimo 8 caracteres." })
      .regex(/[A-Z]/, { error: "A senha deve conter pelo menos uma letra maiúscula." })
      .regex(/[a-z]/, { error: "A senha deve conter pelo menos uma letra minúscula." })
      .regex(/[0-9]/, { error: "A senha deve conter pelo menos um número." })
      .regex(/[^a-zA-Z0-9]/, { error: "A senha deve conter pelo menos um caractere especial." }),
  })
);

const handleSubmit = async ({ valid, values }: FormSubmitEvent) => {
  if (valid) {
    loading.value = true;

    try {
      const userId = route.query.userId as string;
      const secret = route.query.secret as string;

      await authStore.resetPassword(userId, secret, values.password);
      toast.add({ severity: 'success', summary: 'Sucesso', detail: 'Senha alterada! Faça login agora.', life: 3000 });
      router.push('/login');
    } catch (e) {
      toast.add({ severity: 'error', summary: 'Erro', detail: passwordErrorMessage(e) || 'Não foi possível trocar a senha.', life: 3000 });
    } finally {
      loading.value = false;
    }
  }
};
</script>