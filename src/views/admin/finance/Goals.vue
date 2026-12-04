<template>
  <div class="card">
    <AppTable title="Meta(s)" :value="goals" :fields="fields" :loading="loading">
      <template #header-actions>
        <Button label="Nova" icon="pi pi-plus" @click="newGoal" />
      </template>
      <template #extra-columns-end>
        <Column header="Imagem">
          <template #body="{ data }">
            <Skeleton v-if="loading" width="100%" height="1rem" />
            <template v-else>
              <Image :src="data.image_url" :alt="data.title" width="50" height="50" v-if="data.image_url"
                class="overflow-hidden border-circle" preview />
            </template>
          </template>
        </Column>
      </template>
      <template #actions="{ data }">
        <Button aria-label="Editar" icon="pi pi-pencil" text rounded severity="secondary" @click="editGoal(data)" />
        <Button aria-label="Excluir" icon="pi pi-trash" text rounded severity="danger" @click="confirmDelete(data)" /> </template>
    </AppTable>

    <AppFormDialog v-model:visible="goalDialog" :header="selectedGoal.$id ? 'Editar Meta' : 'Nova Meta'" :fields="fields"
      :initialValues="selectedGoal" :resolver="resolver" requiredFile :currentFileUrl="selectedGoal.image_url"
      :loading="saving" @submit="saveGoal" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
import { useToast } from "primevue/usetoast";
import Column from "primevue/column";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import { z } from 'zod';
import { zodResolver } from "@primevue/forms/resolvers/zod";
import { DatePicker, FileUpload, InputNumber, Textarea, useConfirm } from "primevue";
import { GoalService, type IGoal } from "@/services/goal";
import { dateToISOString, type IFields } from "@/functions/utils";
import AppTable from "@/components/AppTable.vue";
import AppFormDialog from "@/components/AppFormDialog.vue";
import dayjs from "dayjs";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

const saving = ref(false);

onMounted(() => {
  loadServices();
});

const loadServices = async () => {
  try {
    goals.value = await GoalService.list();
  } catch (error) {
    console.error("Erro ao carregar:", error);
  } finally {
    loading.value = false;
  }
};

const goals = ref<IGoal[]>([]);

const toast = useToast();
const confirm = useConfirm();

const loading = ref(true);

const goalDialog = ref(false);
const selectedGoal = ref<IGoal>({} as IGoal);

const fields = computed<IFields[]>(() => [
  { name: "title", label: "Título", component: InputText, col: "12" },
  { name: "description", label: "Descrição", component: Textarea, col: "12" },
  {
    name: "deadline", label: "Prazo final", component: DatePicker, col: "6", props: {
      showButtonBar: true,
      manualInput: false,
      showIcon: true,
      focusOnShow: false,
      iconDisplay: 'input',
      variant: 'filled'
    }
  },
  {
    name: "target_amount", label: "Valor", component: InputNumber, col: "6", props: {
      mode: 'currency', currency: 'BRL', locale: 'pt-BR',
      minFractionDigits: 2,
    }
  },
  {
    name: "current_amount", label: "Valor atual", component: InputNumber, col: "6", hidden: true, props: {
      mode: 'currency', currency: 'BRL', locale: 'pt-BR',
      minFractionDigits: 2,
      readonly: true,
    }
  },
  {
    name: "file", label: "Imagem", component: FileUpload, col: "12", hiddenTable: true, emptyMessage: "Nenhuma imagem selecionada.",
    props: { chooseLabel: "Imagem", accept: "image/*", maxFileSize: MAX_FILE_SIZE, "upload-button-props": { style: { display: "none" } } },
  },
]);

const goalSchema = z.object({
  title: z.string({ error: "Título obrigatório" }),
  description: z.string({ error: "Descrição obrigatória" }),
  target_amount: z.number({ error: "Valor alvo obrigatório" }),
  deadline: z.custom().refine((date) => date instanceof Date || typeof date === 'string', "Data obrigatória").transform((date) => dateToISOString(date as Date | string)),
});

const resolver = ref(zodResolver(goalSchema));

const saveGoal = async (values: Partial<IGoal>, file?: File) => {
  saving.value = true;
  try {
    const payload = {
      ...values,
      image_url: selectedGoal.value.image_url,
    }

    const response = await GoalService.upsert(selectedGoal.value.$id, payload, file);
    const index = goals.value.findIndex((item: IGoal) => item.$id === response.$id);

    if (index !== -1) {
      goals.value[index] = response;
    } else {
      goals.value.push(response);
    }

    toast.add({
      severity: "success",
      summary: "Sucesso!",
      detail: "Meta salvo com sucesso.",
      life: 3000,
    });
  } catch (error) {
    console.error("Erro ao salvar:", error);
    toast.add({ severity: "error", summary: "Erro", detail: "Falha ao registrar a meta.", life: 3000 });
  } finally {
    saving.value = false;
    hideDialog();
  }
};

const confirmDelete = (goal: IGoal) => {
  confirm.require({
    message: 'Você tem certeza que deseja excluir está meta?',
    header: goal.title,
    rejectProps: {
      label: 'Não',
      severity: 'secondary',
      outlined: true
    },
    acceptProps: {
      label: 'Sim',
      severity: 'danger'
    },
    accept: async () => {
      try {
        await GoalService.delete(goal);
        goals.value = goals.value.filter((item: IGoal) => item.$id !== goal.$id);

        toast.add({
          severity: "success",
          summary: "Sucesso",
          detail: "Meta excluída com sucesso!",
          life: 3000,
        });

      } catch (error) {
        const err = error as Error;
        console.error("Erro ao enviar formulário:", err);

        toast.add({
          severity: "error",
          summary: "Erro",
          detail: err.message || "Falha ao excluir os dados. Tente novamente.",
          life: 4000,
        });
      }
    },
  });
};

const newGoal = async () => {
  selectedGoal.value = {} as IGoal;
  goalDialog.value = true;
};

const editGoal = async (goal: IGoal) => {
  selectedGoal.value = {
    ...goal,
    deadline: goal.deadline ? dayjs(goal.deadline).format('DD/MM/YYYY') : null,
  };
  goalDialog.value = true;
};

const hideDialog = () => {
  goalDialog.value = false;
};

</script>