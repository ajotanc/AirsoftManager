<template>
  <div class="flex align-items-center justify-content-center flex-1 surface-ground p-3">
    <div class="surface-card p-4 shadow-3 border-round w-full lg:w-4">
      <div class="text-center mb-3">
        <Image src="/images/exd.webp" :alt="TEAM_NAME" imageClass="w-6rem h-6rem" />
        <h1 class="text-900 text-3xl font-bold uppercase m-0">JUNTE-SE A NÓS</h1>
        <span class="text-sm font-italic m-0">Onde a estratégia encontra a irmandade.</span>
      </div>

      <Form :resolver="resolver" :initialValues="initialValues" @submit="handleRegister" class="flex flex-column gap-4">
        <FormField name="name" v-slot="$field" class="flex flex-column gap-2">
          <FloatLabel variant="in">
            <InputText id="name" type="text" autocomplete="name" class="w-full" v-model="$field.value" fluid />
            <label for="name">Nome Completo</label>
          </FloatLabel>
          <Message v-if="$field.invalid" severity="error" size="small" variant="simple">
            {{ $field.error.message }}
          </Message>
        </FormField>
        <FormField name="email" v-slot="$field" class="flex flex-column gap-2">
          <FloatLabel variant="in">
            <InputText id="email" type="text" autocomplete="email" class="w-full" v-model="$field.value" fluid />
            <label for="email">E-mail</label>
          </FloatLabel>
          <Message v-if="$field.invalid" severity="error" size="small" variant="simple">
            {{ $field.error.message }}
          </Message>
        </FormField>
        <FormField v-if="$props.role === 'visitor'" name="team" v-slot="$field" class="flex flex-column gap-2">
          <FloatLabel variant="in">
            <Select inputId="team" ariaLabelledby="team_label" :options="TEAMS" class="w-full" v-model="$field.value" fluid filter />
            <label id="team_label" for="team">Equipe</label>
          </FloatLabel>
          <Message v-if="$field.invalid" severity="error" size="small" variant="simple">
            {{ $field.error.message }}
          </Message>
        </FormField>
        <FormField name="password" v-slot="$field" class="flex flex-column gap-2">
          <FloatLabel variant="in">
            <Password inputId="password" autocomplete="new-password" :feedback="false" toggleMask class="w-full" v-model="$field.value" fluid />
            <label for="password">Senha</label>
          </FloatLabel>
          <template v-if="$field.invalid">
            <Message v-for="(error, index) of $field.errors" :key="index" severity="error" size="small" class="text-xs"
              variant="simple">{{ error.message }}</Message>
          </template>
        </FormField>
        <FormField name="confirmPassword" v-slot="$field" class="flex flex-column gap-2">
          <FloatLabel variant="in">
            <Password inputId="confirm_password" autocomplete="new-password" :feedback="false" toggleMask class="w-full" v-model="$field.value" fluid />
            <label for="confirm_password">Confirmar Senha</label>
          </FloatLabel>
          <Message v-if="$field.invalid" severity="error" size="small" variant="simple">
            {{ $field.error.message }}
          </Message>
        </FormField>

        <FormField name="consent" v-slot="$field" class="flex flex-column gap-2">
          <p id="consent_purpose" class="m-0 text-sm text-600">
            Usamos seus dados para criar sua conta e gerir sua participação na equipe.
          </p>
          <div class="flex align-items-start gap-2">
            <Checkbox v-model="$field.value" binary inputId="consent" aria-describedby="consent_purpose" />
            <label for="consent" class="text-sm line-height-3">
              Li e aceito os
              <RouterLink to="/terms" target="_blank" class="consent-link">Termos de Uso</RouterLink>
              e a
              <RouterLink to="/privacy" target="_blank" class="consent-link">Política de Privacidade</RouterLink>.
            </label>
          </div>
          <Message v-if="$field.invalid" severity="error" size="small" variant="simple">
            {{ $field.error.message }}
          </Message>
        </FormField>

        <Button type="submit" label="Cadastrar" :loading="loading" />
      </Form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import { zodResolver } from "@primevue/forms/resolvers/zod";
import { z } from "zod";

import { Form, FormField, type FormSubmitEvent } from "@primevue/forms";
import InputText from "primevue/inputtext";
import Password from "primevue/password";
import Button from "primevue/button";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import Checkbox from "primevue/checkbox";
import { useOperator } from "@/composables/useOperator";

import { TEAM_NAME, TEAMS } from "@/constants/airsoft";
import { LEGAL_VERSION } from "@/constants/legal";
import { passwordErrorMessage } from "@/functions/passwordError";

const { authStore } = useOperator();
const router = useRouter();
const toast = useToast();

const loading = ref(false);
const initialValues = ref({
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  team: undefined,
  consent: false
});

const props = defineProps<{
  role: string;
}>();

const resolver = zodResolver(
  z.object({
    name: z.string().min(1, { error: "O nome completo é obrigatório." })
      .trim()
      .regex(/^[A-ZÀ-Ÿa-zà-ÿ]+(?:\s+[A-ZÀ-Ÿa-zà-ÿ]+)+$/, {
        error: "Informe o seu nome completo.",
      }),
    email: z.string().min(1, { error: "O e-mail é obrigatório." }).email({ error: "Email inválido." }),
    password: z
      .string()
      .min(8, { error: "A senha deve ter no mínimo 8 caracteres." })
      .regex(/[A-Z]/, { error: "Pelo menos uma letra maiúscula." })
      .regex(/[a-z]/, { error: "Pelo menos uma letra minúscula." })
      .regex(/[0-9]/, { error: "Pelo menos um número." })
      .regex(/[^a-zA-Z0-9]/, { error: "Pelo menos um caractere especial." }),
    confirmPassword: z.string().min(1, { error: "A confirmação é obrigatória." }),
    consent: z.boolean().refine((value) => value === true, { error: "Aceite os Termos de Uso e a Política de Privacidade para continuar." }),
    team: z.string().nullish().optional()
  })
    .refine((data) => data.password === data.confirmPassword, {
      error: "As senhas não coincidem.",
      path: ["confirmPassword"],
    })
    .superRefine((data, ctx) => {
      if (props.role === 'visitor' && !data.team) {
        ctx.addIssue({
          code: "custom",
          message: "O nome do seu time ou 'Independente' é obrigatório para visitantes.",
          path: ["team"],
        });
      }
    })
);

const handleRegister = async ({ valid, values }: FormSubmitEvent) => {
  if (valid) {
    loading.value = true;
    try {
      await authStore.register(props.role, values.email, values.password, values.name, values.team, LEGAL_VERSION);
      toast.add({ severity: "success", summary: "Bem-vindo", detail: "Verifique seu e-mail!", life: 5000 });
      router.push("/awaiting-verification");
    } catch (error) {
      const err = error as Error & { error?: string };
      toast.add({ severity: "error", summary: "Erro", detail: passwordErrorMessage(err) || err.error || err.message || "Falha ao registrar.", life: 3000 });
    } finally {
      loading.value = false;
    }
  }
};
</script>
<style scoped>
.consent-link {
  color: var(--p-primary-color);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}
</style>
