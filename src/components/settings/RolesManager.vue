<template>
  <section class="roles" aria-labelledby="roles-title">
    <div class="roles__head">
      <i class="ri-shield-user-line" aria-hidden="true"></i>
      <div class="roles__head-text">
        <h2 id="roles-title" class="roles__title">Cargos e permissões</h2>
        <p class="roles__hint">
          Crie cargos e escolha o que cada um pode fazer. A mudança vale para todos que têm o cargo assim que você salvar.
        </p>
      </div>
      <Button label="Novo cargo" icon="pi pi-plus" @click="openNew" />
    </div>

    <div v-if="loading" aria-busy="true" aria-live="polite">
      <Skeleton v-for="n in 3" :key="n" height="4.5rem" border-radius="10px" class="mb-2" />
    </div>

    <ul v-else class="roles__list" aria-label="Cargos cadastrados">
      <li v-for="role in roles" :key="role.$id" class="roles__item">
        <div class="roles__item-main">
          <div class="roles__item-name">
            <strong>{{ role.name }}</strong>
            <Tag v-if="role.locked" value="Travado" severity="secondary" />
            <Tag v-else-if="role.system" value="Do sistema" severity="info" />
            <span class="roles__count">{{ counts[role.$id] ?? 0 }} operador(es)</span>
          </div>
          <p v-if="role.description" class="roles__item-desc">{{ role.description }}</p>
          <p class="roles__item-caps">
            <template v-if="role.locked">Todas as permissões.</template>
            <template v-else-if="role.capabilities.length === 0">Nenhuma permissão extra.</template>
            <template v-else>{{ role.capabilities.length }} permissão(ões): {{ summary(role) }}</template>
          </p>
        </div>
        <div class="roles__item-actions">
          <Button icon="pi pi-pencil" severity="secondary" text rounded :aria-label="`Editar o cargo ${role.name}`"
            :disabled="role.locked" @click="openEdit(role)" />
          <Button icon="pi pi-trash" severity="danger" text rounded :aria-label="`Apagar o cargo ${role.name}`"
            :disabled="role.locked || role.system" @click="askDelete(role)" />
        </div>
      </li>
    </ul>

    <AppFormDialog v-model:visible="dialog" :header="editing ? 'Editar cargo' : 'Novo cargo'" :fields="fields" :initialValues="initialValues"
      :resolver="resolver" :loading="saving" submitLabel="Salvar cargo" @submit="save" @field-change="onFieldChange">
      <!-- as capacidades têm visual próprio: grupos com descrição de cada uma -->
      <template #field-limited="{ field }">
        <div class="flex align-items-center justify-content-between gap-3">
          <label for="role_limited">Acesso de visitante (sem escola, loadout, financeiro e mensalidade)</label>
          <ToggleSwitch inputId="role_limited" v-model="field.value" />
        </div>
      </template>
      <template #field-capabilities="{ field: $field }">
        <fieldset v-for="group in CAPABILITY_GROUPS" :key="group.group" class="roles__group">
          <legend>{{ group.group }}</legend>
          <div v-for="capability in group.items" :key="capability.key" class="roles__capability">
            <Checkbox v-model="$field.value" :inputId="`cap_${capability.key}`" :value="capability.key"
              :disabled="!authStore.can(capability.key)" />
            <label :for="`cap_${capability.key}`">
              <span class="roles__capability-label">{{ capability.label }}</span>
              <span class="roles__capability-desc">{{ capability.description }}</span>
              <span v-if="!authStore.can(capability.key)" class="roles__capability-desc">Você não tem esta permissão, então não pode concedê-la.</span>
            </label>
          </div>
        </fieldset>
        <Message v-if="$field.invalid" severity="error" size="small" variant="simple">{{ $field.error?.message }}</Message>
      </template>

      <template #extra-actions>
        <div v-if="serverError" class="col-12">
          <Message severity="error" size="small" role="alert">{{ serverError }}</Message>
        </div>
      </template>
    </AppFormDialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { z } from "zod";
import { zodResolver } from "@primevue/forms/resolvers/zod";
import { useConfirm } from "primevue/useconfirm";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import ToggleSwitch from "primevue/toggleswitch";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { CAPABILITIES, CAPABILITY_GROUPS, CAPABILITY_KEYS, isValidRoleKey, type Capability } from "@/constants/permissions";
import { RoleService, suggestRoleKey, type IRole } from "@/services/role";
import { ActionError } from "@/services/action";
import { useOperator } from "@/composables/useOperator";
import AppFormDialog from "@/components/AppFormDialog.vue";
import type { IFields, FieldChangePayload } from "@/functions/utils";

const toast = useToast();
const confirm = useConfirm();
const { authStore } = useOperator();

// os cargos já vêm na store (carregados com a sessão): aqui só se busca a contagem de operadores por cargo
const loading = ref(true);
const counts = ref<Record<string, number>>({});
const roles = computed(() => authStore.roles);

const dialog = ref(false);
const saving = ref(false);
const editing = ref<IRole | null>(null);
const serverError = ref("");
const initialValues = ref({ key: "", name: "", description: "", limited: false, capabilities: [] as Capability[] });

// campos do formulário: nome, chave e descrição são campos comuns; "capabilities" é desenhado pelo slot acima
const fields = computed<IFields[]>(() => [
  { name: "name", label: "Nome do cargo", component: InputText, col: "6", props: { maxlength: 80 } },
  { name: "key", label: "Chave (não muda depois)", component: InputText, col: "6", props: { maxlength: 36, disabled: !!editing.value } },
  { name: "description", label: "Descrição (opcional)", component: InputText, col: "12", props: { maxlength: 255 } },
  { name: "limited", label: "Acesso de visitante", component: ToggleSwitch, col: "12" },
  { name: "capabilities", label: "Permissões", component: Checkbox, col: "12" },
]);

const labelOf = (key: Capability) => CAPABILITIES.find((capability) => capability.key === key)?.label ?? key;
const summary = (role: IRole) => role.capabilities.map(labelOf).join(", ");

// validação do formulário (Zod); a chave só é conferida em cargo novo e não pode repetir uma existente
const schema = computed(() =>
  z.object({
    name: z.string({ error: "Dê um nome ao cargo." }).trim().min(1, "Dê um nome ao cargo.").max(80, "Use até 80 caracteres."),
    key: editing.value
      ? z.string()
      : z
          .string({ error: "Informe a chave do cargo." })
          .refine(isValidRoleKey, "Use letras minúsculas, números e \"_\", começando por letra (até 36).")
          .refine((key) => !roles.value.some((role) => role.$id === key), "Já existe um cargo com esta chave."),
    description: z.string().max(255, "Use até 255 caracteres.").optional(),
    limited: z.boolean(),
    capabilities: z.array(z.enum(CAPABILITY_KEYS as [Capability, ...Capability[]])),
  }),
);
const resolver = computed(() => zodResolver(schema.value));

const openNew = () => {
  editing.value = null;
  serverError.value = "";
  initialValues.value = { key: "", name: "", description: "", limited: false, capabilities: [] };
  dialog.value = true;
};

const openEdit = (role: IRole) => {
  editing.value = role;
  serverError.value = "";
  initialValues.value = { key: role.$id, name: role.name, description: role.description ?? "", limited: !!role.limited, capabilities: [...role.capabilities] };
  dialog.value = true;
};

// em cargo novo, a chave acompanha o nome enquanto ele é digitado
const onFieldChange = ({ name, value, form }: FieldChangePayload<typeof initialValues.value>) => {
  if (name === "name" && !editing.value) form?.setFieldValue("key", suggestRoleKey(String(value ?? "")));
};

const save = async (values: typeof initialValues.value) => {
  saving.value = true;
  serverError.value = "";
  try {
    const { role, updated } = await RoleService.save({
      key: values.key,
      name: values.name,
      description: values.description,
      limited: values.limited,
      capabilities: values.capabilities,
    });
    // deu certo: atualiza a lista local, sem pedir tudo de novo ao servidor
    authStore.setRole(role);
    if (!(role.$id in counts.value)) counts.value = { ...counts.value, [role.$id]: 0 };
    dialog.value = false;
    toast.add({
      severity: "success",
      summary: "Cargo salvo",
      detail: updated > 0 ? `Permissões atualizadas para ${updated} operador(es).` : "Cargo salvo.",
      life: 4000,
    });
  } catch (error) {
    serverError.value = error instanceof ActionError ? error.message : "Não foi possível salvar o cargo. Tente de novo.";
  } finally {
    saving.value = false;
  }
};

const askDelete = (role: IRole) => {
  confirm.require({
    header: "Apagar cargo",
    message: (counts.value[role.$id] ?? 0) > 0
      ? `Há ${counts.value[role.$id]} operador(es) em "${role.name}". Mude o cargo deles antes de apagar.`
      : `Apagar o cargo "${role.name}"? Isso não pode ser desfeito.`,
    icon: "pi pi-exclamation-triangle",
    rejectProps: { label: "Não", severity: "secondary", outlined: true },
    acceptProps: { label: "Sim", severity: "danger" },
    accept: async () => {
      try {
        await RoleService.remove(role.$id);
        // deu certo: tira da lista local
        authStore.dropRole(role.$id);
        const { [role.$id]: _removed, ...rest } = counts.value;
        counts.value = rest;
        toast.add({ severity: "success", summary: "Cargo apagado", detail: `"${role.name}" foi removido.`, life: 3000 });
      } catch (error) {
        toast.add({ severity: "error", summary: "Não foi possível apagar", detail: error instanceof ActionError ? error.message : "Tente de novo.", life: 5000 });
      }
    },
  });
};

onMounted(async () => {
  try {
    counts.value = await RoleService.countByRole();
  } catch (error) {
    console.error("Erro ao contar operadores por cargo:", error);
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.roles {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.875rem;
  padding: 1.25rem;
  margin-top: 1.5rem;
}

.roles__head {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  margin-bottom: 1rem;
}

.roles__head > i {
  font-size: 1.5rem;
  color: var(--p-primary-color);
}

.roles__head-text {
  flex: 1;
  min-width: 0;
}

.roles__title {
  margin: 0;
  font-size: 1.125rem;
}

.roles__hint {
  margin: 0.25rem 0 0;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.roles__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.5rem;
}

.roles__item {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  padding: 0.75rem 0.875rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.625rem;
}

.roles__item-main {
  flex: 1;
  min-width: 0;
}

.roles__item-name {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}

.roles__count {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.roles__item-desc,
.roles__item-caps {
  margin: 0.25rem 0 0;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
  overflow-wrap: anywhere;
}

.roles__item-actions {
  display: flex;
  gap: 0.25rem;
}

.roles__form {
  display: grid;
  gap: 1rem;
}

.roles__fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: 1rem;
}

.roles__fields-wide {
  grid-column: 1 / -1;
}

.roles__group {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.625rem;
  padding: 0.5rem 0.875rem 0.75rem;
  margin: 0;
}

.roles__group legend {
  padding: 0 0.375rem;
  font-weight: 600;
}

.roles__capability {
  display: flex;
  gap: 0.625rem;
  align-items: flex-start;
  padding: 0.375rem 0;
}

.roles__capability label {
  display: grid;
  gap: 0.125rem;
  cursor: pointer;
}

.roles__capability-label {
  font-weight: 500;
}

.roles__capability-desc {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.roles__footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
