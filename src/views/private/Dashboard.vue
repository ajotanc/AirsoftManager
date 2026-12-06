<template>
  <div v-if="!isActiveOperator" class="flex-none p-2 w-full">
    <Card class="border-t-[3px] border-red-500 text-center">
      <template #content>
        <div class="flex flex-col gap-4">
          <i class="pi pi-lock text-4xl text-red-500"></i>
          <h2 class="m-0">Aguardando Aprovação</h2>
          <div class="flex flex-col gap-1">
            <span>Aguardando validação do comando.</span>
            <span>Finalize o seu cadastro, <span class="font-bold cursor-pointer text-red-500"
                @click="$router.push('/profile')">clique aqui</span>!</span>
          </div>
        </div>
      </template>
    </Card>
  </div>

  <div v-else-if="isActiveOperator" class="flex flex-wrap p-4">
    <div class="flex-none w-full flex justify-end px-2 pt-2">
      <NotificationBell />
    </div>

    <div class="flex-none p-2 w-full">
      <Level :operator="operator" :qrcode="true" />
    </div>

    <template v-if="!isVisitor">
      <div class="flex-none p-2 w-full">
        <FinanceHealthCard />
      </div>
      <div class="flex-none p-2 w-full md:w-1/4">
        <Card @click="$router.push('/administrative/finance/payments')" class="cursor-pointer">
          <template #title>Financeiro</template>
          <template #content>{{ openPayments.length }} Pagamento(s) em aberto</template>
        </Card>
      </div>
      <div class="flex-none p-2 w-full md:w-1/4">
        <Card @click="$router.push('/administrative/school')" class="cursor-pointer">
          <template #title>Escola</template>
          <template #content>{{ missingCerts?.length }} Prova(s) pendente(s)</template>
        </Card>
      </div>
      <div class="flex-none p-2 w-full md:w-1/4">
        <Card @click="$router.push('/arsenal')" class="cursor-pointer">
          <template #title>Arma(s)</template>
          <template #content>{{ arsenal.length }} Arma(s) cadastrada(s)</template>
        </Card>
      </div>
      <div class="flex-none p-2 w-full md:w-1/4">
        <Card @click="$router.push('/loadout')" class="cursor-pointer">
          <template #title>Loadout(s)</template>
          <template #content>{{ loadout.length }} Loadout(s) cadastrado(s)</template>
        </Card>
      </div>
    </template>

    <div v-if="showTacticalMap" class="flex-none p-2 w-full">
      <Card>
        <template #title>Mapa Tático</template>
        <template #content>
          <Map />
        </template>
      </Card>
    </div>

    <div class="flex-none p-2 w-full" v-if="isTournamentActive">
      <Card>
        <template #title>Torneio(s)</template>
        <template #content>
          <TournamentList />
        </template>
      </Card>
    </div>

    <div class="flex-none p-2 w-full">
      <Card>
        <template #title>Cronograma</template>
        <template #content>
          <ArenaSchedule />
        </template>
      </Card>
    </div>

    <div class="flex-none p-2 w-full">
      <Card>
        <template #content>
          <OperatorList />
        </template>
      </Card>
    </div>

    <div class="flex-none p-2 w-full">
      <Card>
        <template #title>Evento(s)</template>
        <template #content>
          <EventList />
        </template>
      </Card>
    </div>

    <template v-if="!isVisitor">
      <div class="flex-none p-2 w-full">
        <Card>
          <template #title>Meta(s)</template>
          <template #content>
            <GoalList />
          </template>
        </Card>
      </div>
      <div class="flex-none p-2 w-full">
        <Card>
          <template #title>Aniversariante(s)</template>
          <template #content>
            <BirthdayList />
          </template>
        </Card>
      </div>
    </template>
  </div>

  <nav v-if="visibleActions.length" class="admin-nav-container shadow-3 p-4 [--p-button-sm-icon-only-width:2.25rem] fixed bottom-4 left-1/2 transform-[translateX(-50%)] w-[90vw] max-w-93.75 bg-(--p-card-background) rounded-(--p-card-border-radius) z-1 flex items-center justify-between" aria-label="Atalhos de gestão">
    <div v-for="(item, index) in visibleActions" :key="index" class="nav-item">
      <Button v-if="item.to" as="router-link" :to="item.to" :icon="item.icon" rounded size="small" class="no-underline"
        :aria-label="item.label" v-tooltip.top="item.label" />
      <Button v-else type="button" :icon="item.icon" rounded size="small" class="no-underline" :aria-label="item.label"
        v-tooltip.top="item.label" @click="item.command" />
    </div>
  </nav>

  <AppScanner v-model:visible="openScannerDialog" @detect="onDetect" header="QR Code" />
  <AdminBroadcastDialog v-model:visible="openBroadcastDialog" />

</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, ref } from "vue";
import { useQuery } from "@tanstack/vue-query";
import router from "@/router";

import Card from "primevue/card";
import Button from "primevue/button";
import Level from "@/components/operators/Level.vue";
import EventList from "@/components/EventList.vue";
import BirthdayList from "@/components/BirthdayList.vue";
import OperatorList from "@/components/operators/List.vue";
import GoalList from "@/components/GoalList.vue";
import ArenaSchedule from "@/components/ArenaSchedule.vue";
import TournamentList from "@/components/tournament/TournamentList.vue";
import AppScanner from "@/components/AppScanner.vue";
import AdminBroadcastDialog from "@/components/admin/AdminBroadcastDialog.vue";
import Map from "@/components/Map.vue";
import NotificationBell from "@/components/NotificationBell.vue";
import FinanceHealthCard from "@/components/FinanceHealthCard.vue";

import { PaymentService, type IPayment } from "@/services/payment";
import { SchoolService } from "@/services/school";
import { useOperator } from "@/composables/useOperator";
import { useSettingsStore } from "@/stores/settings";
import type { AdminAction } from "@/functions/utils";
import type { Capability } from "@/constants/permissions";

const { operator, isActiveOperator, authStore } = useOperator();
const { isVisitor } = authStore;
const { $id, arsenal, loadout } = operator.value;

const openScannerDialog = ref(false);
const openBroadcastDialog = ref(false);

// storeToRefs: desestruturar a store congelava o valor de quando a tela abre (o mapa sumia se as configurações chegassem depois)
const { isTournamentActive, showTacticalMap } = storeToRefs(useSettingsStore());

const {
  data: missingCerts,
} = useQuery({
  queryKey: ['school', 'missing', $id],
  queryFn: () => SchoolService.getMissingCertifications($id),
});

const {
  data: payments,
  // isLoading
} = useQuery({
  queryKey: ['payments', 'operator', $id],
  queryFn: () => PaymentService.listByOperator($id),
});

const openPayments = computed(() => {
  if (!payments.value) return [];
  return payments.value.filter((p: IPayment) => p.status === 'created');
});


function onDetect(operatorId?: string) {
  if (operatorId) {
    router.push(`/verify/operator/${operatorId}`);
  }
};

// atalhos de gestão do painel: cada um aparece só para quem tem a capacidade correspondente
const adminActions: AdminAction[] = [
  { label: 'Operadores', icon: 'ri-group-line', to: '/management/operators', can: ['operators.view'] },
  { label: 'Pagamentos', icon: 'ri-wallet-line', to: '/management/finance/payments', can: ['finance.manage'] },
  { label: 'Gerar comunicado', icon: 'ri-megaphone-line', command: () => openBroadcastDialog.value = true, can: ['broadcast.generate'] },
  { label: 'Eventos', icon: 'ri-calendar-event-line', to: '/management/events', can: ['events.view', 'events.manage'] },
  { label: 'Cronogramas', icon: 'ri-calendar-schedule-line', to: '/management/schedules', can: ['schedules.manage'] },
  { label: 'Ler QR do operador', icon: 'ri-health-book-line', command: () => openScannerDialog.value = true, can: ['operators.personal_data'] },
];
const visibleActions = computed(() => adminActions.filter((action) => authStore.canAny(action.can as Capability[])));

</script>

<style>
.admin-nav-container .p-button .p-button-icon {
  font-size: 1rem;
}
</style>
