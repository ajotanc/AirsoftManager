<template>
  <div class="flex items-center justify-center min-h-screen p-6">
    <div v-if="loading">Buscando dados no sistema...</div>

    <div v-else-if="weapon" class="bg-exd-bg p-6 shadow-4 rounded-border max-w-120 w-full text-center">
      <i class="pi pi-shield text-6xl text-green-500 mb-6"></i>
      <h1 class="text-2xl font-bold mb-2">{{ weapon.name }}</h1>
      <Tag :value="WEAPON_TYPES[weapon.type]" severity="success" class="mb-6"></Tag>

      <div class="text-left border-t border-gray-200 pt-4">
        <p><strong>Proprietário:</strong> {{ weapon.operator.codename }} <a
            :href="`https://wa.me/${weapon.operator.phone}`" target="_blank"><span class="pi pi-whatsapp text-[green]"
></span></a></p>
        <p><strong>FPS:</strong> {{ weapon.fps }}</p>
        <p><strong>Joule:</strong> {{ weapon.joule != null ? Number(weapon.joule).toFixed(2).replace('.', ',') : '-' }}</p>
        <p><strong>Serial:</strong> {{ weapon.invoice }}</p>
        <p class="mt-4 text-sm text-gray-500">
          Se você encontrou este equipamento perdido, por favor entre em contato com a equipe.
        </p>
      </div>
    </div>
    <div v-else class="text-red-500 font-bold">
      Equipamento não encontrado ou QR Code inválido.
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { WEAPON_TYPES } from '@/constants/airsoft';
import { callAction } from '@/services/action';

const route = useRoute();
const weapon = ref(null);
const loading = ref(true);

onMounted(async () => {
  const weaponId = route.params.id;

  try {
    // página pública (sem login): o servidor devolve só o necessário para entrar em contato com o dono
    weapon.value = (await callAction('arsenal.verify', { arsenalId: weaponId })).weapon;
  } catch (e) {
    console.error(e);
  } finally {
    loading.value = false;
  }
});

</script>