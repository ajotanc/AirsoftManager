<template>
    <Button icon="ri-notification-3-line" rounded severity="secondary" class="notification-bell"
        :class="{ 'has-unread': unread.length }" v-tooltip.left="'Notificações'"
        :aria-label="unread.length ? `Notificações: ${unread.length} não lidas` : 'Notificações'" @click="open" />

    <Popover ref="popover" class="notification-popover" aria-label="Notificações">
        <div class="notification-panel flex flex-column">
            <header class="notification-header border-bottom-1 surface-border flex align-items-center justify-content-between gap-3">
                <h2 class="m-0 text-lg font-semibold text-900">Notificações</h2>
                <div v-if="items.length" class="notification-actions flex gap-1 -my-2">
                    <Button icon="ri-check-double-line" text rounded severity="secondary"
                        aria-label="Marcar todas como lidas" v-tooltip.bottom="'Marcar todas como lidas'"
                        :disabled="!unread.length" :loading="busy" @click="markAll" />
                    <Button icon="ri-delete-bin-line" text rounded severity="danger"
                        aria-label="Apagar lidas" v-tooltip.bottom="'Apagar lidas'"
                        :disabled="unread.length === items.length" :loading="busy" @click="confirmRemoveRead" />
                </div>
            </header>

            <div v-if="!items.length" class="flex flex-column align-items-center text-center gap-1">
                <img src="/images/notification/stars-icon-black.svg" alt="" width="72" height="32" class="notification-empty opacity-30" />
                <span class="font-semibold text-900">Nada novo por aqui</span>
                <span class="text-sm text-600">Suas notificações aparecem aqui.</span>
            </div>
            <ul v-else class="notification-list m-0 p-0 flex flex-column">
                <li v-for="(item, index) in items" :key="item.$id" class="surface-border" :class="{ 'border-top-1': index }">
                    <Button text severity="secondary" class="notification-item" fluid @click="visit(item)">
                        <!-- não lida: tom escuro; lida: claro -->
                        <span class="flex flex-column flex-1 text-left gap-1" :class="item.read ? 'text-500' : 'text-900'">
                            <span v-if="!item.read" class="p-hidden-accessible">Não lida.</span>
                            <span class="flex justify-content-between gap-2">
                                <span class="font-bold">{{ item.title }}</span>
                                <span class="text-xs white-space-nowrap">{{ dayjs(item.$createdAt).format('DD/MM HH:mm') }}</span>
                            </span>
                            <span class="text-sm">{{ item.body }}</span>
                        </span>
                    </Button>
                </li>
            </ul>

            <footer class="notification-footer border-top-1 surface-border flex flex-column gap-2">
                <div class="flex align-items-center justify-content-between gap-3">
                    <label for="push_enabled" class="text-sm text-700">Avisos neste aparelho</label>
                    <ToggleSwitch inputId="push_enabled" :modelValue="enabled" :disabled="!supported || blocked || switching"
                        @update:modelValue="onToggle" />
                </div>
                <small v-if="!supported" class="text-600">Este navegador não recebe avisos. No iPhone, instale o app na tela de início.</small>
                <small v-else-if="blocked" class="text-600">Os avisos estão bloqueados. Libere nas permissões do site, no navegador.</small>
            </footer>
        </div>
    </Popover>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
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
const busy = ref(false);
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

const open = (event: Event) => {
    popover.value?.toggle(event);
    load();
};

const onToggle = async (on: boolean) => {
    switching.value = true;
    try {
        // bloqueado já tem o texto abaixo do switch; o pedido ignorado não mostraria nada
        if (!(await toggle(on)) && !blocked.value) {
            toast.add({ severity: 'warn', summary: 'Notificações', detail: 'Permita as notificações no aparelho e tente de novo.', life: 5000 });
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
    busy.value = true;
    try {
        await Promise.all(unread.value.map(markRead));
    } catch (error) {
        fail('Não foi possível marcar como lidas.', error);
    } finally {
        busy.value = false;
    }
};

const confirmRemoveRead = () => confirm.require({
    header: 'Apagar notificações',
    message: 'Apagar todas as notificações já lidas?',
    acceptProps: { label: 'Sim', severity: 'danger' },
    rejectProps: { label: 'Não', severity: 'secondary', outlined: true },
    accept: async () => {
        busy.value = true;
        try {
            await Promise.all(items.value.filter((item) => item.read).map(async (item) => {
                await NotificationService.remove(item.$id);
                items.value = items.value.filter((other) => other.$id !== item.$id);
            }));
        } catch (error) {
            fail('Não foi possível apagar as notificações.', error);
        } finally {
            busy.value = false;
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
/* o painel abre alinhado à direita do sino (2.5rem): a seta fica no meio dele */
.notification-popover.p-popover::before,
.notification-popover.p-popover::after {
    left: auto;
    margin-left: 0;
    right: 1.25rem;
    translate: 50%;
}

.notification-panel {
    width: min(22rem, 82vw);
    gap: var(--p-popover-content-padding);
}

.notification-actions .p-button-icon {
    font-size: 1.25rem;
}

.notification-header {
    padding-bottom: var(--p-popover-content-padding);
}

.notification-footer {
    padding-top: var(--p-popover-content-padding);
}

/* o desenho é quadrado e as estrelas só ocupam a faixa do meio */
.notification-empty {
    object-fit: cover;
}

.notification-list {
    list-style: none;
    max-height: 50vh;
    overflow-y: auto;
}

.notification-list .notification-item {
    justify-content: flex-start;
    padding-inline: 0;
}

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
