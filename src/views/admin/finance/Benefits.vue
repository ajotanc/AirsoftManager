<template>
  <div class="card">
    <AppTable title="Benefício(s)" resourceName="benefícios" :value="benefits" :fields="fields" :loading="loading" :sortByDate="false">
      <template #header-actions>
        <Button label="Novo" icon="pi pi-plus" @click="newBenefit" />
      </template>
      <template #actions="{ data }">
        <Button aria-label="Editar" icon="pi pi-pencil" text rounded severity="secondary" @click="editBenefit(data)" />
        <Button aria-label="Excluir" icon="pi pi-trash" text rounded severity="danger" @click="confirmDelete(data)" />
      </template>
    </AppTable>

    <AppFormDialog v-model:visible="dialog" :header="selected.$id ? 'Editar Benefício' : 'Novo Benefício'" :fields="fields"
      :initialValues="selected" :resolver="resolver" :loading="saving" narrow @submit="saveBenefit">
      <template #field-percent="{ field }">
        <span id="percent_label" class="text-sm font-bold">Tipo</span>
        <SelectButton v-model="field.value" :options="BENEFIT_TYPES" optionLabel="label" optionValue="value" :allowEmpty="false"
          fluid aria-labelledby="percent_label" />
      </template>
      <template #field-recurring="{ field }">
        <div class="flex items-center justify-between gap-4">
          <label for="recurring">Recorrente</label>
          <ToggleSwitch inputId="recurring" v-model="field.value" @update:modelValue="(value: boolean) => (recurring = !!value)" />
        </div>
      </template>
      <template #field-reference="{ field }">
        <FloatLabel v-if="!recurring" variant="in">
          <DatePicker inputId="reference" view="month" dateFormat="mm/yy" :minDate="thisMonth" showIcon iconDisplay="input" fluid
            :modelValue="monthToDate(field.value)"
            @update:modelValue="(date: Date | Date[] | (Date | null)[] | null | undefined) => (field.value = date instanceof Date ? dayjs(date).format('MM/YYYY') : null)" />
          <label for="reference">Mês do benefício</label>
        </FloatLabel>
      </template>
    </AppFormDialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import { z } from "zod";
import { zodResolver } from "@primevue/forms/resolvers/zod";
import { DatePicker, FloatLabel, Select, SelectButton, ToggleSwitch, useConfirm } from "primevue";
import { BENEFIT_TYPES } from "@/constants/benefits";
import dayjs from "dayjs";
import { BenefitService, type IBenefit } from "@/services/benefit";
import { OperatorService, type IOperator } from "@/services/operator";
import type { IFields } from "@/functions/utils";
import AppTable from "@/components/AppTable.vue";
import AppFormDialog from "@/components/AppFormDialog.vue";

const toast = useToast();
const confirm = useConfirm();

const benefits = ref<IBenefit[]>([]);
const operators = ref<IOperator[]>([]);
const loading = ref(true);
const saving = ref(false);
const dialog = ref(false);
const selected = ref<IBenefit>({} as IBenefit);
// o campo "mês" some quando o benefício é recorrente
const recurring = ref(false);
const thisMonth = dayjs().startOf("month").toDate();

type ReferenceInput = string | Date | null | undefined;

const monthToDate = (value: ReferenceInput): Date | null => {
  if (value instanceof Date) return value;
  return typeof value === "string" && /^\d{2}\/\d{4}$/.test(value) ? dayjs(`${value.slice(3)}-${value.slice(0, 2)}-01`).toDate() : null;
};

const normalizeReference = (value: ReferenceInput): string | null => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : dayjs(value).format("MM/YYYY");
  }
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (/^\d{2}\/\d{4}$/.test(trimmed)) return trimmed;
  // Aceita também MM/AA digitado manualmente (ex: 01/27 -> 01/2027)
  if (/^\d{2}\/\d{2}$/.test(trimmed)) return `${trimmed.slice(0, 3)}20${trimmed.slice(3)}`;
  return null;
};
const idOf = (value: IBenefit["operator"]) => (typeof value === "string" ? value : value.$id);

onMounted(async () => {
  try {
    [benefits.value, operators.value] = await Promise.all([BenefitService.list(), OperatorService.listActive()]);
  } catch (error) {
    console.error("Erro ao carregar:", error);
  } finally {
    loading.value = false;
  }
});

const fields = computed<IFields[]>(() => [
  {
    name: "operator", label: "Operador", component: Select, col: "12",
    props: { options: operators.value, optionLabel: "codename", optionValue: "$id", filter: true, disabled: !!selected.value.$id },
  },
  {
    name: "percent", label: "Tipo", component: Select, col: "12",
    props: { options: BENEFIT_TYPES, optionLabel: "label", optionValue: "value" },
  },
  { name: "recurring", label: "Recorrente", component: ToggleSwitch, col: "12" },
  { name: "reference", label: "Mês", component: InputText, col: "12" },
  { name: "reason", label: "Motivo", component: InputText, col: "12" },
]);

const schema = z
  .object({
    operator: z.string({ error: "Operador obrigatório" }).min(1, "Operador obrigatório"),
    percent: z.number({ error: "Escolha o tipo do benefício" }).refine((value) => BENEFIT_TYPES.some((type) => type.value === value), "Escolha o tipo do benefício"),
    recurring: z.boolean().default(false),
    reference: z.preprocess(
      (value) => normalizeReference(value as ReferenceInput),
      z.string({ error: "Informe um mês válido no formato MM/AAAA" }).nullable(),
    ),
    reason: z.string({ error: "Motivo inválido" }).max(255, "Até 255 caracteres").nullish(),
  })
  .superRefine((value, context) => {
    if (value.recurring) return;

    if (!value.reference) {
      context.addIssue({ code: "custom", path: ["reference"], message: "Escolha o mês do benefício no formato MM/AAAA" });
      return;
    }

    const chosen = dayjs(`${value.reference.slice(3)}-${value.reference.slice(0, 2)}-01`);
    if (!chosen.isValid()) {
      context.addIssue({ code: "custom", path: ["reference"], message: "Mês inválido. Use o formato MM/AAAA" });
      return;
    }

    if (chosen.isBefore(dayjs().startOf("month"), "month")) {
      context.addIssue({ code: "custom", path: ["reference"], message: "Esse mês já passou. Escolha o mês atual ou um futuro." });
    }
  });
const resolver = ref(zodResolver(schema));

const newBenefit = () => {
  selected.value = { recurring: false } as IBenefit;
  recurring.value = false;
  dialog.value = true;
};

const editBenefit = (benefit: IBenefit) => {
  selected.value = { ...benefit, operator: idOf(benefit.operator) };
  recurring.value = benefit.recurring;
  dialog.value = true;
};

const saveBenefit = async (values: Partial<Omit<IBenefit, "reference"> & { reference: ReferenceInput }>) => {
  saving.value = true;
  try {
    const { benefit: saved, regeneratedPayment } = await BenefitService.save(selected.value.$id, {
      operator: values.operator as string,
      percent: values.percent as number,
      recurring: !!values.recurring,
      reference: values.recurring ? null : normalizeReference(values.reference),
      reason: values.reason ?? "",
    });
    const index = benefits.value.findIndex((item) => item.$id === saved.$id);
    if (index !== -1) benefits.value[index] = saved;
    else benefits.value.unshift(saved);
    const detail = regeneratedPayment
      ? `Benefício salvo e mensalidade de ${saved.reference} regerada com o desconto.`
      : "Benefício salvo com sucesso.";
    toast.add({ severity: "success", summary: "Sucesso!", detail, life: 4000 });
    dialog.value = false;
  } catch (error) {
    console.error("Erro ao salvar:", error);
    const message = error instanceof Error ? error.message : "Falha ao salvar o benefício.";
    toast.add({ severity: "error", summary: "Erro", detail: message, life: 5000 });
  } finally {
    saving.value = false;
  }
};

const confirmDelete = (benefit: IBenefit) => {
  const operator = operators.value.find((item) => item.$id === idOf(benefit.operator));
  confirm.require({
    message: "Você tem certeza que deseja excluir este benefício? As cobranças já geradas continuam como estão.",
    header: operator?.codename ?? "Benefício",
    rejectProps: { label: "Não", severity: "secondary", outlined: true },
    acceptProps: { label: "Sim", severity: "danger" },
    accept: async () => {
      try {
        await BenefitService.remove(benefit.$id);
        benefits.value = benefits.value.filter((item) => item.$id !== benefit.$id);
        toast.add({ severity: "success", summary: "Sucesso", detail: "Benefício excluído com sucesso!", life: 3000 });
      } catch (error) {
        console.error("Erro ao excluir:", error);
        toast.add({ severity: "error", summary: "Erro", detail: (error as Error).message || "Falha ao excluir. Tente novamente.", life: 4000 });
      }
    },
  });
};
</script>
