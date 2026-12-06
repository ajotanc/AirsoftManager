<template>
  <Dialog :visible="visible" @update:visible="$emit('update:visible', $event)"
    :header="payment?.description || 'Efetuar Pagamento'" modal :closable="true" :key="payment?.$id"
    class="w-[90vw]! max-w-93.75!">
    <div class="flex flex-wrap">
      <div v-if="payment?.category === 'goal'" class="flex-none p-2 w-full">
        <FloatLabel variant="in">
          <InputNumber v-model="localAmount" mode="currency" currency="BRL" locale="pt-BR" :min="1" fluid input-id="amount" />
          <label for="amount">Quanto deseja contribuir?</label>
        </FloatLabel>
      </div>

      <div class="flex-none p-2 w-full flex flex-col items-center gap-4">
        <div v-if="loading"
          class="flex justify-center items-center w-full border rounded-border border-blue-300 relative h-81.5"
>
          <Skeleton width="276px" height="276px" border-radius="0" />
          <span class="absolute"><i class="ri-loop-right-line animate-spin inline-block"></i> Atualizando QR Code...</span>
        </div>
        <img v-else :src="localPixData.base64" alt="QR Code Pix" class="w-full border rounded-border border-blue-300" />

        <InputGroup>
          <IftaLabel>
            <InputText id="pix-copy" :value="localPixData.payload" readonly fluid />
            <label for="pix-copy">Código PIX Copia e Cola</label>
          </IftaLabel>
          <InputGroupAddon>
            <Button aria-label="Copiar chave Pix" icon="pi pi-copy" @click="copyPix" class="h-full" :disabled="loading" />
          </InputGroupAddon>
        </InputGroup>
      </div>

      <Divider class="px-2 m-2" />

      <div class="flex-none p-2 w-full pb-0">
        <FileUpload accept="image/*, application/pdf" customUpload @uploader="onUploader" :maxFileSize="MAX_FILE_SIZE"
          fluid chooseLabel="Buscar" uploadLabel="Enviar" :cancel-button-props="{ style: { display: 'none' } }">
          <template #content="{ files, removeFileCallback }">
            <div v-for="(file, index) of files" :key="file.name + file.type + file.size"
              class="flex items-center gap-4 p-2 rounded-border border border-white/10 bg-exd-bg w-full my-2">
              <img v-if="file.type.startsWith('image/')" :src="file.objectURL" :alt="file.name"
                class="w-12 h-12 rounded-border object-fit-cover shrink-0" />
              <div v-else class="flex items-center justify-center rounded-border bg-surface-800 w-12 h-12 shrink-0">
                <i class="ri-file-pdf-2-line text-3xl text-red-500"></i>
              </div>
              <div class="flex flex-col overflow-hidden grow">
                <span class="font-medium text-sm text-truncate">{{ file.name }}</span>
                <span class="text-xs text-surface-400">{{ formatFileSize(file.size) }}</span>
              </div>
              <Button aria-label="Remover arquivo" icon="pi pi-times" severity="danger" text rounded @click="removeFileCallback(index)" class="shrink-0" />
            </div>
          </template>
          <template #empty>
            <span class="text-sm">Selecione o comprovante após pagar.</span>
          </template>
        </FileUpload>
      </div>
    </div>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  Dialog, Button, InputText, InputNumber, InputGroup, InputGroupAddon,
  FileUpload, Divider, FloatLabel, useToast, Skeleton
} from 'primevue';
import type { FileUploadUploaderEvent } from 'primevue/fileupload';
import { PaymentService, type IPayment } from '@/services/payment';
import { formatFileSize } from '@/functions/utils';

interface IProps {
  visible: boolean;
  payment: IPayment | null;
}

const props = defineProps<IProps>();
const emit = defineEmits(['update:visible', 'submit']);

const toast = useToast();
const MAX_FILE_SIZE = 2 * 1024 * 1024;

const localAmount = ref<number>(0);
const loading = ref(false);
const localPixData = ref({ payload: '', base64: '' });

let debounceTimer: ReturnType<typeof setTimeout>;

const fetchPixData = async (amount: number) => {
  if (!props.payment) return;

  loading.value = true;
  try {
    const data = await PaymentService.generatePix(
      amount,
      props.payment.description,
      props.payment.$id
    );
    localPixData.value = data;
  } catch (error) {
    toast.add({ severity: 'error', summary: 'Erro', detail: 'Não foi possível gerar o QR Code.', life: 3000 });
  } finally {
    loading.value = false;
  }
};

watch(() => props.visible, async (isOpen) => {
  if (isOpen && props.payment) {
    localAmount.value = props.payment.amount || 0;
    await fetchPixData(localAmount.value);
  }
});

watch(localAmount, (newValue, oldValue) => {
  if (newValue === oldValue || newValue <= 0) return;

  loading.value = true;
  clearTimeout(debounceTimer);

  debounceTimer = setTimeout(async () => {
    await fetchPixData(newValue);
  }, 800);
});

const copyPix = () => {
  navigator.clipboard.writeText(localPixData.value.payload);
  toast.add({ severity: 'success', summary: 'Copiado', detail: 'PIX copiado!', life: 3000 });
};

const onUploader = (event: FileUploadUploaderEvent) => {
  const file = Array.isArray(event.files) ? event.files[0] : event.files;
  if (!file) return;

  emit('submit', {
    file,
    amount: localAmount.value
  });
};
</script>