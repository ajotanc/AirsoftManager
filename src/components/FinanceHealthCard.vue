<template>
    <Card class="cursor-pointer" role="link" tabindex="0" @click="open" @keydown.enter="open">
        <template #content>
            <div class="flex flex-col gap-4">
                <div class="flex items-center justify-between gap-4">
                    <h2 class="m-0 text-xl font-semibold text-exd-heading">Saúde da Equipe</h2>
                    <i class="ri-arrow-right-s-line text-2xl text-exd-muted" aria-hidden="true" />
                </div>

                <div>
                    <span class="block text-4xl font-bold leading-tight" :class="data && data.balance < 0 ? 'text-red-700' : 'text-exd-heading'">
                        {{ money(data?.balance) }}
                    </span>
                    <span class="text-sm text-exd-soft">Saldo disponível em caixa</span>
                </div>

                <div class="flex flex-col gap-2">
                    <span class="text-sm text-exd-soft">{{ moved ? 'Movimento' : 'Sem movimentação' }} em {{ dayjs().locale('pt-br').format('MMMM [de] YYYY') }}</span>
                    <!-- barra de vida do mês: o verde é o que sobrou das entradas, o vermelho é o que saiu -->
                    <div class="grid grid-cols-[repeat(20,1fr)] gap-0.75 h-3.5" aria-hidden="true">
                        <span class="rounded-xs transform-[skewX(-16deg)]" v-for="cell in CELLS" :key="cell" :class="cellColor(cell)" />
                    </div>
                </div>

                <dl class="flex justify-between gap-4 m-0">
                    <div>
                        <dt class="text-sm text-exd-soft"><i class="ri-arrow-down-circle-fill text-green-700 mr-1" aria-hidden="true" />Entradas</dt>
                        <dd class="m-0 font-semibold text-exd-heading">{{ money(data?.month.income) }}</dd>
                    </div>
                    <div class="text-right">
                        <dt class="text-sm text-exd-soft"><i class="ri-arrow-up-circle-fill text-red-700 mr-1" aria-hidden="true" />Saídas</dt>
                        <dd class="m-0 font-semibold text-exd-heading">{{ money(data?.month.expense) }}</dd>
                    </div>
                </dl>
            </div>
        </template>
    </Card>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import dayjs from 'dayjs';
import 'dayjs/locale/pt-br';
import Card from 'primevue/card';
import { CashflowService } from '@/services/cashflow';
import { availableBalance, keptShare, monthTotals } from '@/functions/cashflow';
import { formatCurrency } from '@/functions/utils';

const CELLS = 20;
const router = useRouter();

const { data } = useQuery({
    queryKey: ['cashflow', 'health'],
    queryFn: async () => {
        const rows = await CashflowService.listTotals();
        return { balance: availableBalance(rows), month: monthTotals(rows, dayjs().format('MM/YYYY')) };
    },
});

const moved = computed(() => !!data.value && data.value.month.income + data.value.month.expense > 0);
// sobrou algo, por pouco que seja: pelo menos um bloco verde
const kept = computed(() => (data.value ? Math.ceil(keptShare(data.value.month) * CELLS) : 0));

const cellColor = (cell: number) => (!moved.value ? 'bg-surface-200' : cell <= kept.value ? 'bg-green-600' : 'bg-red-500');
const money = (value?: number) => (value === undefined ? '—' : formatCurrency(value));
const open = () => router.push('/administrative/finance/cashflow');
</script>
