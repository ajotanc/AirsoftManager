<template>
    <div class="card">
        <AppTable title="Evento(s)" :value="events" :fields="fields" :loading="loading" icon="ri-calendar-event-line">
            <template #header-actions>
                <Button v-if="authStore.can('events.manage')" label="Novo" icon="pi pi-plus" @click="newEvent" />
            </template>
            <template #actions="{ data }">
                <Button v-if="authStore.can('events.manage')" aria-label="Editar" icon="pi pi-pencil" rounded severity="info" v-tooltip.top="'Editar'" @click="editEvent(data)"
                    :disabled="data.is_finished" />
                <Button aria-label="Detalhes" icon="pi pi-link" @click="goToEvent(data.$id)" rounded v-tooltip.top="'Detalhes'" />
                <ButtonShare :event="data" aria-label="Copiar conteúdo" icon="pi pi-copy" rounded severity="warn"
                    v-tooltip.top="'Copiar Conteúdo'" />
                <ButtonShare :event="data" aria-label="Compartilhar" icon="pi pi-share-alt" rounded severity="help"
                    v-tooltip.top="'Compartilhar'" />
                <Button v-if="authStore.can('events.manage')" aria-label="Excluir" icon="pi pi-trash" rounded severity="danger" v-tooltip.top="'Excluir'"
                    @click="confirmDelete(data)" :disabled="data.is_finished" />
            </template>
        </AppTable>

        <AppFormDialog v-model:visible="eventDialog" :header="selectedEvent.$id ? 'Editar Evento' : 'Novo Evento'" :fields="fields"
            :initialValues="selectedEvent" :resolver="resolver" requiredFile :currentFileUrl="selectedEvent.thumbnail"
            :loading="saving" @submit="saveEvent" />
    </div>
</template>

<script setup lang="ts">
import { callAction } from "@/services/action";
import { ref, onMounted } from "vue";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import DatePicker from "primevue/datepicker";
import InputMask from "primevue/inputmask";
import FileUpload from "primevue/fileupload";
import MultiSelect from "primevue/multiselect";
import { z } from 'zod';
import { zodResolver } from "@primevue/forms/resolvers/zod";
import { InputNumber, ToggleSwitch, useConfirm } from "primevue";
import { EventService, type IEvent } from "@/services/event";
import { formatDate, goToEvent, type IFields } from "@/functions/utils";
import { EVENT_TYPES, RULES } from "@/constants/airsoft";
import Editor from "primevue/editor";
import ButtonShare from "@/components/ButtonShare.vue";
import AppFormDialog from "@/components/AppFormDialog.vue";
import { useOperator } from "@/composables/useOperator";

const { authStore } = useOperator();

onMounted(() => {
    loadServices();
});

const loadServices = async () => {
    try {
        events.value = await EventService.list();
    } catch (error) {
        console.error("Erro ao carregar serviços:", error);
        toast.add({ severity: 'error', summary: 'Erro', detail: 'Falha ao carregar dados.' });
    } finally {
        loading.value = false;
    }
};

const loading = ref(true);
const events = ref<IEvent[]>([]);

const toast = useToast();
const confirm = useConfirm();

const eventDialog = ref(false);
const selectedEvent = ref({} as IEvent);

const saving = ref(false);

const MAX_FILE_SIZE = 5 * 1024 * 1024

const missionSchema = z.object({
    title: z.string({ error: "Campo obrigatório" }).min(5, { error: "Título muito curto" }),
    description: z.string({ error: "Campo obrigatório" }).min(10, { error: "Briefing insuficiente" }),
    location: z.string({ error: "Campo obrigatório" }).min(3, { error: "Local obrigatório" }),
    types: z.array(z.union([z.string(), z.number()])).min(1, { message: "Selecione pelo menos um tipo" }),
    date: z.custom().refine((date) => date instanceof Date || typeof date === 'string', "Data obrigatória").transform((date) => date && formatDate(date).toISOString()),
    startTime: z.string({ error: "Início obrigatório" }).trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (00:00 - 23:59)"),
    endTime: z.string({ error: "Término obrigatório" }).trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (00:00 - 23:59)"),
    rule: z.string().nullish(),
    minimum_effective: z.number({ error: "Efetivo mínimo obrigatório" }),
    allow_visitors: z.boolean().default(false),
    location_url: z.url({ error: "Insira uma URL válida" }).refine((val) => {
        return val.includes('maps.app.goo.gl');
    }, {
        message: "A URL deve ser um link válido do Google Maps"
    }),
});

const resolver = ref(zodResolver(missionSchema));

/** Avisa o time do evento novo sem segurar a tela: o envio não faz parte do salvamento. */
const announce = (eventId: string) => callAction("event.announce", { eventId }).catch((error) => {
    console.error("Erro ao notificar:", error);
    toast.add({ severity: "warn", summary: "Atenção", detail: "O evento foi salvo, mas a notificação não foi enviada.", life: 5000 });
});

const saveEvent = async (values: Partial<IEvent>, file?: File) => {
    saving.value = true;
    try {
        const payload = {
            ...values,
            location_coords: await getCoordinates(values.location_url!),
            reference: dayjs(values.date).format("MM/YYYY"),
            thumbnail: selectedEvent.value.thumbnail,
        }

        const isNew = !selectedEvent.value.$id;
        const response = await EventService.upsert(selectedEvent.value.$id, payload, file) as IEvent;
        const index = events.value.findIndex((item: IEvent) => item.$id === response.$id);

        if (index !== -1) {
            events.value[index] = response;
        } else {
            events.value.push(response);
        }

        toast.add({
            severity: "success",
            summary: "Sucesso",
            detail: "Evento salvo com sucesso!",
            life: 3000,
        });
        if (isNew && !response.is_finished) announce(response.$id);
    } catch (error) {
        const err = error as Error;
        console.error("Erro ao salvar:", err);
        toast.add({
            severity: "error",
            summary: "Erro",
            detail: err.message || "Falha ao salvar.",
            life: 4000,
        });
    } finally {
        saving.value = false;
        hideDialog();
    }
};

const fields: IFields[] = [
    { name: 'title', label: 'Nome da Missão', component: InputText, col: '12', width: '25%' },
    {
        name: 'is_finished', label: 'Finalizado', component: Select, col: '12', props: {
            options: [
                { label: 'Sim', value: true, severity: 'success' },
                { label: 'Não', value: false, severity: 'danger' },
            ],
            optionLabel: 'label',
            optionValue: 'value'
        },
        hidden: true
    },
    {
        name: 'description', label: 'Briefing da Missão', component: Editor, col: '12', props: {
            editorStyle: "height: 260px",
            placeholder: "Escreva os detalhes da operação aqui..."
        },
        isHtml: true
    },
    {
        name: 'date',
        label: 'Data da Missão',
        component: DatePicker,
        col: '12',
        props: {
            showButtonBar: true,
            manualInput: false,
            showIcon: true,
            focusOnShow: false,
            iconDisplay: 'input',
            variant: 'filled'
        }
    },
    { name: 'startTime', label: 'Início', component: InputMask, col: '4', props: { mask: '99:99' } },
    { name: 'endTime', label: 'Término', component: InputMask, col: '4', props: { mask: '99:99' } },
    { name: 'minimum_effective', label: 'Efetivo Mínimo', component: InputNumber, col: '4' },
    {
        name: 'types', label: 'Tipo de Missão', component: MultiSelect, col: '6', isTag: true,
        props: {
            options: Object.entries(EVENT_TYPES).map(([value, label]) => ({ label, value: Number.parseInt(value) })),
            optionLabel: 'label',
            optionValue: 'value',
            display: 'chip'
        }
    },
    {
        name: 'rule', label: 'Tipo de Regra', component: Select, col: '6', isTag: true,
        props: { options: RULES }
    },
    { name: 'location', label: 'Nome do Local', component: InputText, col: '12' },
    {
        name: 'location_url', label: 'URL Google Maps', component: InputText, col: '12',
    },
    {
        name: "allow_visitors",
        label: "Permitir Visitantes?",
        component: ToggleSwitch,
        col: "6"
    },
    {
        name: "file", label: "Imagem", component: FileUpload, col: "12", hiddenTable: true, emptyMessage: "Nenhuma imagem selecionada.",
        props: { chooseLabel: "Imagem", accept: "image/*", maxFileSize: MAX_FILE_SIZE, multiple: false, "upload-button-props": { style: { display: "none" } } },
    },
];

const getCoordinates = async (url: string) => {
    const response = await fetch(`https://live-interactions.vercel.app/api/v1/airsoft/coordinates?url=${encodeURIComponent(url)}`);
    const { coords } = await response.json();
    return coords;
}


const confirmDelete = (event: IEvent) => {
    confirm.require({
        message: 'Você tem certeza que deseja excluir este evento?',
        header: event.title,
        rejectProps: {
            label: 'Não',
            severity: 'secondary',
            outlined: true
        },
        acceptProps: {
            label: 'Sim',
            severity: 'danger'
        },
        accept: async () => {
            try {
                await EventService.delete(event);
                events.value = events.value.filter((item: IEvent) => item.$id !== event.$id);

                toast.add({
                    severity: "success",
                    summary: "Sucesso",
                    detail: "Evente excluído com sucesso!",
                    life: 3000,
                });

            } catch (error) {
                const err = error as Error;
                console.error("Erro ao enviar formulário:", err);

                toast.add({
                    severity: "error",
                    summary: "Erro",
                    detail: err.message || "Falha ao salvar os dados. Tente novamente.",
                    life: 4000,
                });
            }
        },
    });
};

const newEvent = async () => {
    selectedEvent.value = {
        types: [1]
    } as IEvent;
    eventDialog.value = true;
};

const editEvent = async (event: IEvent) => {
    selectedEvent.value = {
        ...event,
        date: event.date ? new Date(event.date).toLocaleDateString("pt-BR") : null,
    };

    eventDialog.value = true;
};

const hideDialog = () => {
    eventDialog.value = false;
};

</script>