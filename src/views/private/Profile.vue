<template>
  <div class="flex items-center justify-center min-h-screen px-2 py-2">
    <div class="bg-exd-bg p-6 shadow-3 rounded-border w-full lg:w-full">
      <div class="flex justify-center items-center mb-4">
        <Button type="button" unstyled class="avatar-wrapper cursor-pointer p-0 border-0 border-none [background:none] [font:inherit] relative inline-block rounded-[50%] overflow-hidden" aria-label="Alterar foto de perfil" @click="avatarUpload?.choose()">
          <Avatar :image="operator.avatar" :icon="!operator.avatar ? 'pi pi-user' : undefined"
             size="xlarge" shape="circle" :class="['text-xl bg-gray-200', { 'opacity-50': loadingAvatar }]" />

          <div class="avatar-overlay absolute top-0 left-0 w-full aspect-[1] bg-[rgba(0,0,0,0.5)] flex items-center justify-center opacity-0 [transition:opacity_0.3s_ease] rounded-[50%]">
            <i class="pi pi-camera text-white text-xl"></i>
          </div>

          <div v-if="loadingAvatar" class="absolute top-0 left-0 w-full aspect-[1] flex items-center justify-center bg-[rgba(0,0,0,0.3)] z-20 rounded-[50%]">
            <i class="ri-loader-4-line animate-spin text-white text-2xl"></i>
          </div>
        </Button>
        <!-- seletor de arquivo do PrimeVue (escondido): o botão acima o abre -->
        <FileUpload ref="avatarUpload" mode="basic" accept="image/*" auto customUpload class="hidden" chooseLabel="Escolher foto de perfil"
          @select="handleUpdateAvatar" />
      </div>

      <div class="flex justify-center mb-4">
        <RatingRank :rating="operator.rating" />
      </div>

      <Message v-if="!authStore.isProfileComplete" severity="error" class="mb-4" closable>
        <strong>Complete seu perfil para acessar todas as funcionalidades do sistema.</strong>
      </Message>

      <VisitorProfileForm v-if="authStore.isVisitor" :loading="loading" @submit="handleUpdateProfile" />
      <OperatorProfileForm v-else :loading="loading" @submit="handleUpdateProfile" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Avatar from "primevue/avatar";
import Button from "primevue/button";
import FileUpload, { type FileUploadSelectEvent } from "primevue/fileupload";
import Message from "primevue/message";

import { useOperator } from "@/composables/useOperator";
import { OperatorService, type IOperator } from "@/services/operator";
import { BadgeService } from "@/services/badge";
import RatingRank from "@/components/operators/RatingRank.vue";
import VisitorProfileForm from "@/components/profile/VisitorProfileForm.vue";
import OperatorProfileForm from "@/components/profile/OperatorProfileForm.vue";

const { updateState, operator, authStore } = useOperator();

const router = useRouter();
const toast = useToast();

const loading = ref(false);
const loadingAvatar = ref(false);
const avatarUpload = ref<{ choose: () => void } | null>(null);

const handleUpdateProfile = async ({ valid, values }: { valid: boolean; values: Partial<IOperator> }) => {
  if (!valid) return;

  try {
    loading.value = true;

    if (authStore.isVisitor) {
      values.status = valid;
    }

    const operatorUpdated = await OperatorService.update(operator.value.$id, values);
    const opWithBadges = await BadgeService.syncOperatorBadges(operatorUpdated);

    await updateState(opWithBadges);

    toast.add({
      severity: "success",
      summary: "Sucesso",
      detail: "Dados salvos com sucesso!",
      life: 3000,
    });

    router.push("/dashboard");
  } catch (error) {
    const err = error as Error;
    console.error("Erro ao atualizar perfil:", err);
    toast.add({
      severity: "error",
      summary: "Erro",
      detail: err.message || "Falha ao salvar dados do perfil.",
      life: 3000,
    });
  } finally {
    loading.value = false;
  }
};

const handleUpdateAvatar = async (event: FileUploadSelectEvent) => {
  const file = Array.isArray(event.files) ? event.files[0] : event.files;
  if (!file) return;

  try {
    loadingAvatar.value = true;

    const operatorUpdated = await OperatorService.changeAvatar(
      operator.value,
      file
    );

    if (operator.value) {
      await updateState(operatorUpdated);
    }

    toast.add({
      severity: "success",
      summary: "Sucesso",
      detail: "Foto de perfil atualizada!",
      life: 3000,
    });
  } catch (error) {
    console.error("Erro no processo de avatar:", error);
    toast.add({
      severity: "error",
      summary: "Erro",
      detail: "Falha ao processar a imagem.",
      life: 3000,
    });
  } finally {
    loadingAvatar.value = false;
  }
};
</script>

<style scoped>
.avatar-wrapper:hover .avatar-overlay {
  opacity: 1;
}
</style>
