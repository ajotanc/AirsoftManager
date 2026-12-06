<template>
  <div class="p-4 min-h-screen">
    <div class="flex justify-between items-center mb-4 flex-wrap gap-4">
      <h1 class="text-2xl font-bold m-0 text-exd-heading">Transparência Financeira</h1>
      <div class="flex">
        <InputGroup>
          <FloatLabel variant="in" class="w-40">
            <Select v-model="selectedYear" input-id="year" :options="years" @change="loadServices" fluid />
            <label for="year">Ano</label>
          </FloatLabel>
          <InputGroupAddon>
            <Button aria-label="Atualizar" icon="pi pi-refresh" @click="loadServices" :loading="loading" severity="secondary" />
          </InputGroupAddon>
        </InputGroup>
      </div>
    </div>

    <FinancialTransparencySkeleton v-if="loading" />

    <div v-else class="flex flex-wrap">
      <div class="flex-none p-2 w-full md:w-1/4">
        <div
          class="card shadow-3 p-4 rounded-border h-full flex flex-col justify-between bg-yellow-100 border-l-[3px] border-yellow-900 text-gray-900">
          <div class="flex items-center justify-between mb-4">
            <div>
              <span class="block font-bold mb-2">Saúde Operacional</span>
              <div class="font-bold text-xl">
                {{ paidOperatorsCount }}/{{ totalActiveOperators }} <span class="text-sm font-normal">pagantes</span>
              </div>
            </div>
            <div class="bg-yellow-200 rounded-border w-12 h-12 flex items-center justify-center">
              <i class="ri-team-line text-xl text-yellow-900"></i>
            </div>
          </div>

          <ProgressBar aria-label="Progresso da arrecadação" :value="percentage" :showValue="false" class="h-2!"
            :pt="{ value: { style: { backgroundColor: 'var(--p-yellow-900)' } } }" />

          <div class="mt-2 text-xs flex justify-between items-center">
            <div class="flex gap-1 font-bold flex-wrap text-xs">
              <template v-for="(m, index) in visibleMonths" :key="m.reference">
                <span v-if="index > 0" class="self-center text-surface-400" aria-hidden="true">/</span>
                <Button text :label="m.label" :aria-pressed="activeMonth === m.reference" @click="setActiveMonth(m.monthsAgo)"
                  class="min-h-6! px-1! py-0! text-xs!"
                  :class="activeMonth === m.reference ? 'text-yellow-900! underline' : 'text-surface-600!'" />
              </template>
            </div>
            <span class="whitespace-nowrap font-bold">{{ percentage }}%</span>
          </div>
        </div>
      </div>

      <div class="flex-none p-2 w-full md:w-1/4">
        <div
          class="card shadow-3 p-4 rounded-border h-full flex flex-col justify-between bg-blue-100 border-l-[3px] border-blue-900 text-blue-900 relative">
          <div class="flex items-center justify-between">
            <div>
              <span class="block font-bold mb-2 opacity-90">Saldo em Caixa</span>
              <div class="font-bold text-xl">{{ visibility.balance ? formatCurrency(totalBalance) : 'R$ •••••' }}</div>
            </div>
            <div class="bg-blue-200 rounded-border w-12 h-12 flex items-center justify-center">
              <i class="ri-wallet-line text-xl"></i>
            </div>
          </div>
          <div class="mt-2 text-sm font-medium">Acumulado em {{ selectedYear }}</div>
          <Button text rounded severity="secondary" class="absolute! right-1 bottom-1 text-inherit!"
            :icon="visibility.balance ? 'ri-eye-off-line' : 'ri-eye-line'" v-tooltip.left="visibility.balance ? 'Ocultar' : 'Mostrar'"
            :aria-label="visibility.balance ? 'Ocultar saldo' : 'Mostrar saldo'" @click="toggleVisibility('balance')" />
        </div>
      </div>

      <div class="flex-none p-2 w-full md:w-1/4">
        <div
          class="card shadow-3 p-4 rounded-border h-full flex flex-col justify-between bg-green-100 border-l-[3px] border-green-900 text-green-900 relative">
          <div class="flex items-center justify-between">
            <div>
              <span class="block font-bold mb-2">Total Entradas</span>
              <div class="font-bold text-xl">+ {{ visibility.income ? formatCurrency(totalIncomes) : 'R$ •••••' }}</div>
            </div>
            <div class="bg-green-200 rounded-border w-12 h-12 flex items-center justify-center">
              <i class="ri-arrow-up-line text-xl"></i>
            </div>
          </div>
          <div class="mt-2 text-sm font-bold">
            <span :class="trends.income >= 0 ? 'text-green-900' : 'text-red-900'">
              <i :class="trends.income >= 0 ? 'pi pi-arrow-up' : 'pi pi-arrow-down'"></i> {{ Math.abs(trends.income) }}%
            </span>
            <span class="ml-1 font-normal">vs mês anterior</span>
          </div>
          <Button text rounded severity="secondary" class="absolute! right-1 bottom-1 text-inherit!"
            :icon="visibility.income ? 'ri-eye-off-line' : 'ri-eye-line'" v-tooltip.left="visibility.income ? 'Ocultar' : 'Mostrar'"
            :aria-label="visibility.income ? 'Ocultar entradas' : 'Mostrar entradas'" @click="toggleVisibility('income')" />
        </div>
      </div>

      <div class="flex-none p-2 w-full md:w-1/4">
        <div
          class="card shadow-3 p-4 rounded-border h-full flex flex-col justify-between bg-red-100 border-l-[3px] border-red-900 relative">
          <div class="flex items-center justify-between">
            <div>
              <span class="block text-red-900 font-bold mb-2">Total Saídas</span>
              <div class="text-red-900 font-bold text-xl">- {{ visibility.expense ? formatCurrency(totalExpenses) :
                'R$•••••' }}</div>
            </div>
            <div class="bg-red-200 rounded-border w-12 h-12 flex items-center justify-center">
              <i class="ri-arrow-down-line text-red-900 text-xl"></i>
            </div>
          </div>
          <div class="mt-2 text-sm font-bold text-red-900">
            <span :class="trends.expense <= 0 ? 'text-green-900' : 'text-red-900'">
              <i :class="trends.expense <= 0 ? 'pi pi-arrow-down' : 'pi pi-arrow-up'"></i> {{ Math.abs(trends.expense)
              }}%
            </span>
            <span class="ml-1 font-normal">vs mês anterior</span>
          </div>
          <Button text rounded severity="secondary" class="absolute! right-1 bottom-1 text-inherit!"
            :icon="visibility.expense ? 'ri-eye-off-line' : 'ri-eye-line'" v-tooltip.left="visibility.expense ? 'Ocultar' : 'Mostrar'"
            :aria-label="visibility.expense ? 'Ocultar saídas' : 'Mostrar saídas'" @click="toggleVisibility('expense')" />
        </div>
      </div>

      <div class="flex-none p-2 w-full lg:w-2/3">
        <div class="card shadow-3 p-6 rounded-border bg-white">
          <span class="text-xl font-bold block mb-6">Evolução Mensal (R$)</span>
          <div class="relative h-[40vh] min-h-75">
            <Chart type="bar" :canvasProps="{ role: 'img', 'aria-label': 'Gráfico de barras das receitas e despesas' }" :data="barData" :options="barOptions" class="h-full" />
          </div>
        </div>
      </div>

      <div class="flex-none p-2 w-full lg:w-1/3">
        <div class="card shadow-3 p-6 rounded-border bg-white">
          <span class="text-xl font-bold block mb-6">Gastos por Categoria</span>
          <div class="relative h-[40vh] min-h-75">
            <Chart type="doughnut" :canvasProps="{ role: 'img', 'aria-label': 'Gráfico de rosca da distribuição financeira' }" :data="pieData" :options="pieOptions" class="h-full" />
          </div>
        </div>
      </div>

      <div class="flex-none p-2 w-full">
        <div class="card shadow-3 p-6 rounded-border bg-white">
          <div class="flex justify-between items-center mb-6">
            <span class="text-xl font-bold">Últimas Movimentações</span>
            <Button label="Histórico" icon="pi pi-list" text @click="cashflowDialog = true" />
          </div>

          <ul v-if="cashflows.length > 0" class="list-none p-0 m-0">
            <li v-for="flow in cashflows.slice(0, 10)" :key="flow.$id"
              class="flex items-center py-4 border-b border-exd-border gap-2">
              <div :class="['w-8 h-8 flex items-center justify-center rounded-border shrink-0',
                flow.type === 'income' ? 'bg-green-100' : 'bg-red-100']">
                <i class="text-sm md:text-base" :class="[flow.type === 'income' ? 'pi pi-plus text-green-600' : 'pi pi-minus text-red-600']"></i>
              </div>
              <div class="grow min-w-0 pr-1">
                <div class="font-bold text-exd-heading text-sm leading-tight">{{ flow.description }}</div>
                <div class="text-exd-muted text-xs leading-tight">
                  <template v-if="flow.payment?.operator?.codename">{{ flow.payment.operator.codename }} · </template>
                  {{ dayjs(flow.date).format('DD/MM/YYYY') }} · {{ CATEGORY_MAP[flow.category] || flow.category }}
                </div>
              </div>
              <div :class="['font-bold text-sm md:text-lg shrink-0 whitespace-nowrap text-right pl-2', flow.type === 'income' ? 'text-green-600' : 'text-red-600']">
                {{ flow.type === 'income' ? '+' : '-' }} {{ visibility[flow.type] ?
                  formatCurrency(Math.abs(flow.amount)) : 'R$ •••••' }}
              </div>
            </li>
          </ul>
          <Empty v-else label="Nenhuma transação encontrada." icon="ri-exchange-funds-line" />
        </div>
      </div>
    </div>

    <Dialog v-model:visible="cashflowDialog" header="Histórico de Movimentações" modal
      class="w-[90vw]! max-w-3xl!">
      <AppTable :value="cashflows" :fields="fields" :loading="loading" :header="false" />
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
import Chart from 'primevue/chart';
import Button from 'primevue/button';
import Select from 'primevue/select';
import FloatLabel from 'primevue/floatlabel';
import Dialog from 'primevue/dialog';
import InputGroup from 'primevue/inputgroup';
import InputGroupAddon from 'primevue/inputgroupaddon';
import ProgressBar from 'primevue/progressbar';
import dayjs from "dayjs";
import 'dayjs/locale/pt-br';

import { CashflowService, type ICashflow } from "@/services/cashflow";
import { CASHFLOW_TYPES, TRANSACTION_CATEGORIES } from "@/constants/airsoft";
import AppTable from "@/components/AppTable.vue";
import { DatePicker, InputNumber, InputText } from "primevue";
import FinancialTransparencySkeleton from "@/components/skeleton/FinancialTransparencySkeleton.vue";
import { PaymentService, type IPayment } from "@/services/payment";
import { formatCurrency } from "@/functions/utils";
import Empty from "@/components/Empty.vue";
import type { IOperator } from "@/services/operator";

dayjs.locale('pt-br');

// --- ESTADO ---
const cashflows = ref<ICashflow<IPayment<IOperator>>[]>([]);
const payments = ref<IPayment[]>([]);
const loading = ref(true);
const cashflowDialog = ref(false);

const selectedYear = ref(dayjs().year());
const activeMonth = ref(dayjs().format('MM/YYYY')); // Mês selecionado para o card de Saúde
const years = ref([2024, 2025, 2026]);

const visibility = ref({ balance: true, income: true, expense: true });

const MONTHS_COUNT = 3; // Altere este número para ajustar quantos meses exibir (ex: 3, 4, 5, 6)

const visibleMonths = computed(() => {
  const list = [];

  for (let i = MONTHS_COUNT - 1; i >= 0; i--) {
    const date = dayjs().subtract(i, 'month');
    list.push({
      monthsAgo: i,
      label: date.format('MMMM').toUpperCase(),
      reference: date.format('MM/YYYY')
    });
  }

  return list;
});

// --- MÉTODOS ---
// o Chart.js não lê var(): resolve o token do tema na hora de montar o gráfico
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const toggleVisibility = (key: keyof typeof visibility.value) => visibility.value[key] = !visibility.value[key];

const setActiveMonth = (monthsAgo: number) => {
  activeMonth.value = dayjs().subtract(monthsAgo, 'month').format('MM/YYYY');
};

async function loadServices() {
  loading.value = true;
  try {
    const [cashflowsData, paymentsData] = await Promise.all([
      CashflowService.listAnnual<IPayment<IOperator>>(selectedYear.value),
      PaymentService.list()
    ]);
    cashflows.value = cashflowsData;
    payments.value = paymentsData;
  } catch (e) {
    console.error(e);
  } finally {
    loading.value = false;
  }
}

onMounted(loadServices);

const CATEGORY_MAP = Object.fromEntries(TRANSACTION_CATEGORIES.map(c => [c.value, c.label]));

const totalActiveOperators = computed(() =>
  payments.value.filter(p => p.category === 'monthly_fee' && p.reference === activeMonth.value).length
);

const paidOperatorsCount = computed(() =>
  cashflows.value.filter(c => c.category === 'monthly_fee' && c.reference === activeMonth.value).length
);

const percentage = computed(() =>
  totalActiveOperators.value ? Math.round((paidOperatorsCount.value / totalActiveOperators.value) * 100) : 0
);

// Totais Anuais
const incomes = computed(() => cashflows.value.filter(c => c.type === 'income'));
const totalIncomes = computed(() => incomes.value.reduce((acc, curr) => acc + Number(curr.amount), 0));
const expenses = computed(() => cashflows.value.filter(c => c.type === 'expense'));
const totalExpenses = computed(() => expenses.value.reduce((acc, curr) => acc + Math.abs(Number(curr.amount)), 0));
const totalBalance = computed(() => totalIncomes.value - totalExpenses.value);

// Tendências (Compara Mês Atual vs Anterior)
const trends = computed(() => {
  const current = dayjs().format('MM/YYYY');
  const prev = dayjs().subtract(1, 'month').format('MM/YYYY');

  const getTotals = (ref: string) => cashflows.value
    .filter(f => f.reference === ref)
    .reduce((acc, f) => {
      const val = Math.abs(Number(f.amount));
      f.type === 'income' ? acc.inc += val : acc.exp += val;
      return acc;
    }, { inc: 0, exp: 0 });

  const currTotals = getTotals(current);
  const prevTotals = getTotals(prev);

  const calc = (c: number, p: number) => p === 0 ? (c > 0 ? 100 : 0) : Math.round(((c - p) / p) * 100);

  return { income: calc(currTotals.inc, prevTotals.inc), expense: calc(currTotals.exp, prevTotals.exp) };
});

// Gráficos
const monthlyTotals = computed(() => {
  const inc = Array(12).fill(0);
  const exp = Array(12).fill(0);

  cashflows.value.forEach(({ reference, type, amount }) => {
    if (reference.endsWith(selectedYear.value.toString())) {
      const index = parseInt(reference.substring(0, 2), 10) - 1;
      const val = Math.abs(Number(amount));
      type === 'income' ? inc[index] += val : exp[index] += val;
    }
  });
  return { inc, exp };
});

const barData = computed(() => ({
  labels: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
  datasets: [
    { label: 'Entradas', backgroundColor: token('--p-green-200'), data: monthlyTotals.value.inc },
    { label: 'Saídas', backgroundColor: token('--p-red-200'), data: monthlyTotals.value.exp }
  ]
}));

const pieData = computed(() => {
  const catTotals: Record<string, number> = {};

  expenses.value.forEach(e => {
    const label = CATEGORY_MAP[e.category] || e.category;
    catTotals[label] = (catTotals[label] || 0) + Math.abs(Number(e.amount));
  });

  return {
    labels: Object.keys(catTotals),
    datasets: [{ data: Object.values(catTotals), backgroundColor: [token('--p-surface-400'), token('--p-green-200'), token('--p-yellow-300'), token('--p-purple-300'), token('--p-red-200')] }]
  };
});

// Configurações Table/Chart
const fields = ref([
  { name: "payment.operator.codename", label: "Operador", component: InputText },
  { name: "date", label: "Data", component: DatePicker },
  { name: "description", label: "Descrição", component: InputText },
  { name: "category", label: "Categoria", component: Select, props: { options: TRANSACTION_CATEGORIES } },
  { name: "type", label: "Tipo", component: Select, props: { options: CASHFLOW_TYPES } },
  { name: "amount", label: "Valor", component: InputNumber, props: { mode: 'currency', currency: 'BRL', locale: 'pt-BR' } }
]);

const barOptions = { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { ticks: { callback: (v: number | string) => formatCurrency(Number(v)) } } } };
const pieOptions = { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } };
</script>
