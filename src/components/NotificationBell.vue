<template>
    <Button icon="ri-notification-3-line" rounded severity="secondary" size="small" class="notification-bell [--p-button-sm-icon-only-width:2.25rem]"
        :class="{ 'has-unread': unread.length }" v-tooltip.left="'Notificações'"
        :aria-label="unread.length ? `Notificações: ${unread.length} não lidas` : 'Notificações'" @click="open" />

    <Popover ref="popover" class="notification-popover" aria-label="Notificações" @show="closeOnScroll(true)"
        @hide="closeOnScroll(false)">
        <div class="flex flex-col w-[min(22rem,82vw)] gap-(--p-popover-content-padding)">
            <header class="border-b border-exd-border flex items-center justify-between gap-4 pb-(--p-popover-content-padding)">
                <h2 class="m-0 text-lg font-semibold text-exd-heading">Notificações</h2>
                <div v-if="items.length" class="notification-actions flex gap-1 -my-2 [--p-button-sm-icon-only-width:2.25rem]">
                    <Button icon="ri-check-double-line" text rounded severity="secondary" size="small"
                        aria-label="Marcar todas como lidas" v-tooltip.bottom="'Marcar todas como lidas'"
                        :disabled="!unread.length || !!busy" :loading="busy === 'read'" @click="markAll" />
                    <Button icon="ri-delete-bin-line" text rounded severity="danger" size="small"
                        aria-label="Apagar lidas" v-tooltip.bottom="'Apagar lidas'"
                        :disabled="unread.length === items.length || !!busy" :loading="busy === 'remove'" @click="confirmRemoveRead" />
                </div>
            </header>

            <div v-if="!items.length" class="flex flex-col items-center text-center gap-1">
                <img loading="lazy" decoding="async" src="/images/notification/stars-icon-black.svg" alt="" width="48" height="48" class="opacity-30" />
                <span class="font-semibold text-exd-heading">Nada novo por aqui</span>
                <span class="text-sm text-exd-soft">Suas notificações aparecem aqui.</span>
            </div>
            <ul v-else class="m-0 p-0 flex flex-col [list-style:none] max-h-[50vh] overflow-y-auto">
                <li v-for="(item, index) in items" :key="item.$id" class="border-exd-border" :class="{ 'border-t': index }">
                    <Button text severity="secondary" class="px-0 justify-start" fluid @click="visit(item)">
                        <!-- não lida: tom escuro; lida: claro -->
                        <span class="flex flex-col flex-1 text-left gap-1" :class="item.read ? 'text-exd-muted' : 'text-exd-heading'">
                            <span v-if="!item.read" class="p-hidden-accessible">Não lida.</span>
                            <span class="flex justify-between gap-2">
                                <span class="font-bold">{{ item.title }}</span>
                                <span class="text-xs whitespace-nowrap">{{ dayjs(item.$createdAt).format('DD/MM HH:mm') }}</span>
                            </span>
                            <span class="text-sm">{{ item.body }}</span>
                        </span>
                    </Button>
                </li>
            </ul>

            <footer class="border-t border-exd-border flex flex-col gap-2 pt-(--p-popover-content-padding)">
                <div class="flex items-center justify-between gap-4">
                    <label for="push_enabled" class="text-sm text-exd-text">Avisos neste aparelho</label>
                    <ToggleSwitch inputId="push_enabled" :modelValue="enabled" :disabled="!supported || switching"
                        @update:modelValue="onToggle" />
                </div>
                <small v-if="!supported" class="text-exd-soft">Este navegador não recebe avisos. No iPhone, instale o app na tela de início.</small>
                <small v-else-if="blocked" class="text-exd-soft">Os avisos estão bloqueados. Libere nas permissões do site, no navegador.</small>
            </footer>
        </div>
    </Popover>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import dayjs from 'dayjs';
import Button from 'primevue/button';
import Popover from 'primevue/popover';
import ToggleSwitch from 'primevue/toggleswitch';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import { NotificationService, type INotification } from '@/services/notification';
import { usePush } from '@/composables/usePush';

const router = useRouter();
const toast = useToast();
const confirm = useConfirm();
const { supported, enabled, blocked, sync, toggle } = usePush();

const popover = ref<InstanceType<typeof Popover> | null>(null);
const items = ref<INotification[]>([]);
// qual ação está rodando: só o botão dela gira, o outro fica desabilitado
const busy = ref<'read' | 'remove' | null>(null);
const switching = ref(false);
const unread = computed(() => items.value.filter((item) => !item.read));

const fail = (detail: string, error: unknown) => {
    console.error(detail, error);
    toast.add({ severity: 'error', summary: 'Notificações', detail, life: 5000 });
};

const load = async () => {
    try {
        items.value = await NotificationService.list();
    } catch (error) {
        console.error('Não foi possível carregar as notificações.', error);
    }
};

// o painel acompanha a rolagem e passaria por cima do cabeçalho fixo: fecha quando a página rola
const hide = () => popover.value?.hide();
const closeOnScroll = (on: boolean) => (on ? window.addEventListener : window.removeEventListener)('scroll', hide, { passive: true });
onBeforeUnmount(() => closeOnScroll(false));

const open = (event: Event) => {
    popover.value?.toggle(event);
    load();
};

const onToggle = async (on: boolean) => {
    switching.value = true;
    try {
        // bloqueado também pede de novo: se o navegador ainda permitir, o balão aparece; senão só o usuário libera
        if (!(await toggle(on))) {
            const detail = blocked.value ? 'Bloqueado pelo navegador. Toque no ícone ao lado do endereço e permita as notificações.' : 'Permita as notificações no aparelho e tente de novo.';
            toast.add({ severity: 'warn', summary: 'Notificações', detail, life: 5000 });
        }
    } catch (error) {
        fail('Não foi possível alterar os avisos neste aparelho.', error);
    } finally {
        switching.value = false;
    }
};

const markRead = async (item: INotification) => {
    await NotificationService.markRead(item.$id);
    item.read = true;
};

const markAll = async () => {
    busy.value = 'read';
    try {
        await Promise.all(unread.value.map(markRead));
    } catch (error) {
        fail('Não foi possível marcar como lidas.', error);
    } finally {
        busy.value = null;
    }
};

const confirmRemoveRead = () => confirm.require({
    header: 'Apagar notificações',
    message: 'Apagar todas as notificações já lidas?',
    acceptProps: { label: 'Sim', severity: 'danger' },
    rejectProps: { label: 'Não', severity: 'secondary', outlined: true },
    accept: async () => {
        busy.value = 'remove';
        try {
            await Promise.all(items.value.filter((item) => item.read).map(async (item) => {
                await NotificationService.remove(item.$id);
                items.value = items.value.filter((other) => other.$id !== item.$id);
            }));
        } catch (error) {
            fail('Não foi possível apagar as notificações.', error);
        } finally {
            busy.value = null;
        }
    },
});

const visit = async (item: INotification) => {
    if (!item.read) await markRead(item).catch((error) => console.error(error));
    popover.value?.hide();
    if (item.url) router.push(item.url);
};

onMounted(() => {
    load();
    sync().catch((error) => console.error('Não foi possível atualizar a inscrição de avisos.', error));
});
</script>

<style>
/* global: o Popover é montado fora do componente */
/* o painel abre alinhado à direita do sino (2.25rem): a seta fica no meio dele */
.notification-popover.p-popover::before,
.notification-popover.p-popover::after {
    left: auto;
    margin-left: 0;
    right: 1.125rem;
    translate: 50%;
}

/* mesmo tamanho dos botões do mapa: 36px com ícone de 16px */

.notification-bell.p-button .p-button-icon,
.notification-actions .p-button .p-button-icon {
    font-size: 1rem;
}

/* o desenho é quadrado e as estrelas só ocupam a faixa do meio */

/* há aviso novo: o sino alterna entre a cor normal e o vermelho até tudo ser lido */
.notification-bell.has-unread {
    animation: notification-alert 1.4s ease-in-out infinite;
}

@keyframes notification-alert {
    50% {
        background: var(--p-red-500);
        border-color: var(--p-red-500);
        color: #fff;
    }
}

/* sem movimento: fica vermelho parado */
@media (prefers-reduced-motion: reduce) {
    .notification-bell.has-unread {
        animation: none;
        background: var(--p-red-500);
        border-color: var(--p-red-500);
        color: #fff;
    }
}
</style>
