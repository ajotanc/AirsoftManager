<template>
  <div v-if="!isActiveOperator" class="col-12">
    <Card class="border-top-3 border-red-500 text-center">
      <template #content>
        <div class="flex flex-column gap-3">
          <i class="pi pi-lock text-4xl text-red-500"></i>
          <h2 class="m-0">Aguardando Aprovação</h2>
          <div class="flex flex-column gap-1">
            <span>Aguardando validação do comando.</span>
            <span>Finalize o seu cadastro, <span class="font-bold cursor-pointer text-red-500"
                @click="$router.push('/profile')">clique aqui</span>!</span>
          </div>
        </div>
      </template>
    </Card>
  </div>

  <div v-else-if="isActiveOperator" class="grid p-3">
    <div class="col-12 flex justify-content-end pt-0 pr-0">
      <NotificationBell />
    </div>

    <div class="col-12">
      <Level :operator="operator" :qrcode="true" />
    </div>

    <template v-if="!isVisitor">
      <div class="col-12">
        <FinanceHealthCard />
      </div>
      <div class="col-12 md:col-3">
        <Card @click="$router.push('/administrative/finance/payments')" class="cursor-pointer">
          <template #title>Financeiro</template>
          <template #content>{{ openPayments.length }} Pagamento(s) em aberto</template>
        </Card>
      </div>
      <div class="col-12 md:col-3">
        <Card @click="$router.push('/administrative/school')" class="cursor-pointer">
          <template #title>Escola</template>
          <template #content>{{ missingCerts?.length }} Prova(s) pendente(s)</template>
        </Card>
      </div>
      <div class="col-12 md:col-3">
        <Card @click="$router.push('/arsenal')" class="cursor-pointer">
          <template #title>Arma(s)</template>
          <template #content>{{ arsenal.length }} Arma(s) cadastrada(s)</template>
        </Card>
      </div>
      <div class="col-12 md:col-3">
        <Card @click="$router.push('/loadout')" class="cursor-pointer">
          <template #title>Loadout(s)</template>
          <template #content>{{ loadout.length }} Loadout(s) cadastrado(s)</template>
        </Card>
      </div>
    </template>

    <div v-if="showTacticalMap" class="col-12">
      <Card>
        <template #title>Mapa Tático</template>
        <template #content>
          <Map />
        </template>
      </Card>
    </div>

    <div class="col-12" v-if="isTournamentActive">
      <Card>
        <template #title>Torneio(s)</template>
        <template #content>
          <TournamentList />
        </template>
      </Card>
    </div>

    <div class="col-12">
      <Card>
        <template #title>Cronograma</template>
        <template #content>
          <ArenaSchedule />
        </template>
      </Card>
    </div>

    <div class="col-12">
      <Card>
        <template #content>
          <OperatorList />
        </template>
      </Card>
    </div>

    <div class="col-12">
      <Card>
        <template #title>Evento(s)</template>
        <template #content>
          <EventList />
        </template>
      </Card>
    </div>

    <template v-if="!isVisitor">
      <div class="col-12">
        <Card>
          <template #title>Meta(s)</template>
          <template #content>
            <GoalList />
          </template>
        </Card>
      </div>
      <div class="col-12">
        <Card>
          <template #title>Aniversariante(s)</template>
          <template #content>
            <BirthdayList />
          </template>
        </Card>
      </div>
    </template>
  </div>

  <nav v-if="visibleActions.length" class="admin-nav-container shadow-3" aria-label="Atalhos de gestão">
    <div v-for="(item, index) in visibleActions" :key="index" class="nav-item">
      <Button v-if="item.to" as="router-link" :to="item.to" :icon="item.icon" rounded class="no-underline"
        :aria-label="item.label" v-tooltip.top="item.label" />
      <Button v-else type="button" :icon="item.icon" rounded class="no-underline" :aria-label="item.label"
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
.admin-nav-container {
  position: fixed;
  bottom: 1rem;
  left: 50%;
  transform: translateX(-50%);
  width: 90vw;
  max-width: 375px;
  background: var(--p-card-background);
  border-radius: var(--p-card-border-radius);
  box-shadow: var(--p-card-shadow);
  padding: 1rem;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>