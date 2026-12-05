<template>
  <AppFormDialog v-model:visible="visible" header="Central de Comunicados & IA" :fields="broadcastFields"
    :resolver="resolver" :initialValues="initialValues" submitLabel="Gerar Mensagem" cancelLabel="Fechar"
    :loading="isGenerating" @submit="handleGenerate" @field-change="onFieldChange">
    <template #field-asNotification="{ field }">
      <div class="flex align-items-center justify-content-between gap-3">
        <label for="asNotification">Gerar para notificação</label>
        <ToggleSwitch inputId="asNotification" v-model="field.value" @update:modelValue="setAsNotification" />
      </div>
    </template>
    <template #extra-actions>
      <div v-if="initialValues.messageText" class="col-12 flex flex-column md:flex-row gap-2">
        <Button v-if="initialValues.asNotification" label="Enviar Notificação" icon="ri-notification-3-line" fluid
          :loading="isSending" @click="confirmNotification" />
        <Button label="WhatsApp" aria-label="Compartilhar no WhatsApp" icon="pi pi-whatsapp" severity="success" fluid
          @click="shareWhatsApp" />
        <Button label="Copiar Texto" icon="pi pi-copy" severity="secondary" fluid @click="copyToClipboard" />
      </div>
    </template>
  </AppFormDialog>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { z } from 'zod';
import { zodResolver } from '@primevue/forms/resolvers/zod';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Button from 'primevue/button';
import ToggleSwitch from 'primevue/toggleswitch';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue';

import { TEAM_NAME } from '@/constants/airsoft';
import AppFormDialog from '@/components/AppFormDialog.vue';
import type { IFields, FieldChangePayload } from '@/functions/utils';
import { isBirthdayTodayOrYesterday } from '@/functions/utils';
import { BROADCAST_NOTIFICATION, GeminiService, type BroadcastPromptType } from '@/services/gemini';
import { ActionError, callAction } from '@/services/action';
import { OperatorService, type IOperator } from '@/services/operator';

interface IBroadcastForm {
  promptType: BroadcastPromptType;
  operatorId?: string;
  extraContext?: string;
  messageText?: string;
  asNotification?: boolean;
}

const visible = defineModel<boolean>('visible', { default: false });
const toast = useToast();
const confirm = useConfirm();
const isSending = ref(false);

const isGenerating = ref(false);
const activeOperators = ref<IOperator[]>([]);

const initialValues = ref<IBroadcastForm>({
  promptType: 'school_reminder',
  operatorId: '',
  extraContext: '',
  messageText: '',
  asNotification: false
});

onMounted(async () => {
  try {
    const birthdays = await OperatorService.listBirthdays();
    activeOperators.value = birthdays.filter(op => isBirthdayTodayOrYesterday(op.birth_date));
  } catch (e) {
    console.error("Erro ao carregar lista de aniversariantes:", e);
  }
});

const typeOptions = [
  { label: 'Lembrete de Prova (Escola Êxodo)', value: 'school_reminder' },
  { label: 'Urgência de Recuperação Tática', value: 'recovery_reminder' },
  { label: 'Parabéns ao Aniversariante do Dia', value: 'birthday_reminder' },
  { label: 'Lembrete de Mensalidade do Time', value: 'monthly_fee_reminder' },
  { label: 'Comunicado Tático Geral', value: 'custom' },
];

const broadcastFields = computed<IFields[]>(() => [
  {
    name: 'promptType',
    label: 'Tipo de Comunicado',
    component: Select,
    col: '12',
    props: {
      options: typeOptions,
      optionLabel: 'label',
      optionValue: 'value',
      'onUpdate:modelValue': (val: BroadcastPromptType) => {
        initialValues.value.promptType = val;
        initialValues.value.messageText = '';
        initialValues.value.operatorId = '';
        initialValues.value.extraContext = '';
      }
    }
  },
  {
    name: 'operatorId',
    label: 'Aniversariante',
    component: Select,
    col: '12',
    hidden: initialValues.value.promptType !== 'birthday_reminder',
    props: {
      options: activeOperators.value,
      optionLabel: 'codename',
      optionValue: '$id',
      filter: true
    }
  },
  {
    name: 'extraContext',
    label: 'Contexto do Comunicado',
    component: InputText,
    col: '12',
    hidden: initialValues.value.promptType !== 'custom'
  },
  {
    name: 'asNotification',
    label: 'Gerar para notificação',
    component: ToggleSwitch,
    col: '12'
  },
  {
    name: 'messageText',
    label: 'Mensagem Formatada',
    component: Textarea,
    col: '12',
    props: {
      rows: 6,
      autoResize: true
    }
  }
]);

const broadcastSchema = z.object({
  promptType: z.string({ error: 'Selecione o tipo de comunicado' }),
  operatorId: z.string().optional().nullable(),
  extraContext: z.string().optional().nullable(),
  messageText: z.string().optional().nullable(),
  asNotification: z.boolean().optional().nullable(),
}).refine((data) => {
  if (data.promptType === 'birthday_reminder' && !data.operatorId) {
    return false;
  }
  return true;
}, {
  message: 'Selecione o aniversariante na lista',
  path: ['operatorId']
});

const resolver = ref(zodResolver(broadcastSchema));

const onFieldChange = (payload: FieldChangePayload<IBroadcastForm>) => {
  initialValues.value = {
    ...initialValues.value,
    [payload.name]: payload.value as string | undefined
  };

  if (payload.name !== 'messageText') {
    initialValues.value.messageText = '';
  }
};

const handleGenerate = async (values: IBroadcastForm) => {
  isGenerating.value = true;
  try {
    const selectedOp = values.promptType === 'birthday_reminder'
      ? activeOperators.value.find(op => op.$id === values.operatorId)
      : undefined;

    const text = await GeminiService.generateBroadcast({
      promptType: values.promptType,
      operatorName: selectedOp?.name,
      codename: selectedOp?.codename,
      operatorId: selectedOp?.$id,
      extraContext: values.extraContext,
      asNotification: !!values.asNotification
    });

    initialValues.value = {
      promptType: values.promptType,
      operatorId: values.promptType === 'birthday_reminder' ? values.operatorId : '',
      extraContext: values.promptType === 'custom' ? values.extraContext : '',
      messageText: text,
      asNotification: values.asNotification
    };
    
    toast.add({ severity: 'success', summary: 'Gerado com Sucesso!', detail: 'Mensagem pronta para compartilhamento.', life: 3000 });
  } catch (error) {
    console.error("Erro ao gerar mensagem:", error);
    toast.add({ severity: 'error', summary: 'Erro', detail: 'Falha ao gerar comunicado.', life: 3000 });
  } finally {
    isGenerating.value = false;
  }
};

// o texto de um modo não serve para o outro
const setAsNotification = (asNotification: boolean) => {
  initialValues.value = { ...initialValues.value, asNotification, messageText: '' };
};

const MAX_NOTIFICATION = 300;

const confirmNotification = () => {
  const { promptType, operatorId } = initialValues.value;
  const body = initialValues.value.messageText?.trim() ?? '';
  if (body.length > MAX_NOTIFICATION) {
    toast.add({ severity: 'warn', summary: 'Mensagem longa', detail: `A notificação aceita até ${MAX_NOTIFICATION} caracteres. Gere no modo notificação ou reduza o texto.`, life: 5000 });
    return;
  }
  const { title, url } = BROADCAST_NOTIFICATION[promptType];
  confirm.require({
    header: 'Enviar notificação',
    message: 'Enviar para todos os operadores e visitantes ativos?',
    acceptProps: { label: 'Sim' },
    rejectProps: { label: 'Não', severity: 'secondary', outlined: true },
    accept: async () => {
      isSending.value = true;
      try {
        const { notified } = await callAction<{ notified: number }>('broadcast.notify', { title, body, url: url(operatorId) });
        toast.add({ severity: 'success', summary: 'Notificação enviada', detail: `${notified} pessoa(s) avisada(s).`, life: 3000 });
      } catch (error) {
        console.error('Erro ao enviar notificação:', error);
        toast.add({ severity: 'error', summary: 'Erro', detail: error instanceof ActionError ? error.message : 'Falha ao enviar a notificação.', life: 4000 });
      } finally {
        isSending.value = false;
      }
    }
  });
};

const shareWhatsApp = async () => {
  if (!initialValues.value.messageText) return;

  if (navigator.share) {
    try {
      await navigator.share({
        title: `Comunicado ${TEAM_NAME}`,
        text: initialValues.value.messageText,
      });
      return;
    } catch (e) {
      // Fallback para link WhatsApp se o diálogo Web Share for descartado
    }
  }

  const encodedText = encodeURIComponent(initialValues.value.messageText);
  window.open(`https://api.whatsapp.com/send?text=${encodedText}`, '_blank');
};

const copyToClipboard = async () => {
  if (!initialValues.value.messageText) return;

  try {
    await navigator.clipboard.writeText(initialValues.value.messageText);
    toast.add({ severity: 'info', summary: 'Copiado!', detail: 'Mensagem copiada para a área de transferência.', life: 3000 });
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Erro', detail: 'Não foi possível copiar o texto.', life: 3000 });
  }
};
</script>
