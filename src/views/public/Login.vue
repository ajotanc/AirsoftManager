<template>
  <div class="flex align-items-center justify-content-center flex-1 surface-ground p-3">
    <div class="surface-card p-4 shadow-3 border-round w-full lg:w-4">
      <div class="text-center mb-3">
        <img src="/images/exd.webp" :alt="TEAM_NAME" class="w-6rem h-6rem" />
        <h1 class="text-900 text-3xl font-bold uppercase m-0">{{ TEAM_NAME }}</h1>
        <blockquote class="text-sm font-italic m-0" :cite="TEAM_NAME">"{{ TEAM_MOTTO }}"</blockquote>
      </div>

      <Form v-slot="$form" :resolver="resolver" :initialValues="initialValues" @submit="handleLogin"
        class="flex flex-column gap-3">
        <div class="flex flex-column gap-2">
          <FloatLabel variant="in">
            <InputText id="email" name="email" type="text" autocomplete="username" class="w-full" fluid />
            <label for="email">E-mail</label>
          </FloatLabel>
          <Message v-if="$form.email?.invalid" severity="error" size="small" variant="simple">
            {{ $form.email.error.message }}
          </Message>
        </div>

        <div class="flex flex-column gap-2">
          <FloatLabel variant="in">
            <Password inputId="password" name="password" autocomplete="current-password" :inputProps="{ 'aria-expanded': undefined, 'aria-haspopup': undefined }" :feedback="false" toggleMask class="w-full" fluid />
            <label for="password">Senha</label>
          </FloatLabel>
          <Message v-if="$form.password?.invalid" severity="error" size="small" variant="simple">
            {{ $form.password.error.message }}
          </Message>
        </div>

        <div class="flex flex-column gap-2">
          <Button type="submit" label="Entrar" :loading="loading" />
        </div>
      </Form>

      <div class="mt-2 text-right">
        <RouterLink to="/forgot-password" class="forgot-link">Esqueci minha senha</RouterLink>
        <p class="mt-3 mb-0 text-sm text-600">
          Ao entrar você concorda com os <RouterLink to="/terms" class="forgot-link">Termos de Uso</RouterLink> e a
          <RouterLink to="/privacy" class="forgot-link">Política de Privacidade</RouterLink>.
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { zodResolver } from "@primevue/forms/resolvers/zod";
import { z } from "zod";

import { Form, type FormSubmitEvent } from "@primevue/forms";
import InputText from "primevue/inputtext";
import Password from "primevue/password";
import Button from "primevue/button";
import Message from "primevue/message";
import FloatLabel from "primevue/floatlabel";
import { useToast } from "primevue";
import { TEAM_NAME, TEAM_MOTTO } from "@/constants/airsoft";
import { useOperator } from "@/composables/useOperator";

const router = useRouter();
const { authStore } = useOperator();
const toast = useToast();

const loading = ref(false);
const initialValues = ref({
  email: "",
  password: "",
});

const resolver = zodResolver(
  z.object({
    email: z.email({ error: "Email inválido." }),
    password: z
      .string({ error: "A senha é obrigatória." })
  })
);

const handleLogin = async ({ valid, values }: FormSubmitEvent) => {
  if (valid) {
    loading.value = true;
    try {
      await authStore.login(values.email, values.password);
      router.push("/dashboard");
    } catch (error) {
      const err = error as Error;
      console.error(err);
      toast.add({
        severity: "error",
        summary: "Erro",
        detail: `Falha ao realizar login: ${err.message || "Erro desconhecido"}`,
        life: 3000,
      });
    } finally {
      loading.value = false;
    }
  }
};
</script>
<style scoped>
.forgot-link {
  font-weight: 500;
  color: var(--p-primary-color);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.forgot-link:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 3px;
  border-radius: 2px;
}
</style>
