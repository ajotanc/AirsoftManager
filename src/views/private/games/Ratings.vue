<template>
    <div class="card">
        <AppTable title="Voto(s)" :value="ratings" :fields="fields" :loading="loading" icon="ri-bookmark-3-line">
            <template #header-actions>
                <Button label="Novo" icon="pi pi-plus" @click="newRating" />
            </template>
            <template #actions="{ data }">
                <Button aria-label="Editar" icon="pi pi-pencil" text rounded severity="secondary" @click="editRating(data)" />
                <Button aria-label="Excluir" icon="pi pi-trash" text rounded severity="danger" @click="confirmDelete(data)" /> </template>
        </AppTable>

        <AppFormDialog v-model:visible="ratingDialog" header="Detalhes do Voto" :fields="fields" :initialValues="selectedRating"
            :resolver="resolver" :loading="saving" @submit="saveRating" />
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Select from "primevue/select";
import { z } from 'zod';
import { zodResolver } from "@primevue/forms/resolvers/zod";
import { SKILL_ATTRIBUTES } from "@/constants/airsoft";
import { Rating, useConfirm } from "primevue";
import { RatingService, type IRating } from "@/services/rating";
import { OperatorService, type IOperator } from "@/services/operator";
import { type IFields } from "@/functions/utils";
import AppFormDialog from "@/components/AppFormDialog.vue";
import { useOperator } from "@/composables/useOperator";

const { operator } = useOperator();

const loading = ref(true);
const ratings = ref<IRating<IOperator, IOperator>[]>([]);
const operators = ref<IOperator[]>([]);

const toast = useToast();
const confirm = useConfirm();

const ratingDialog = ref(false);
const saving = ref(false);
const selectedRating = ref({} as IRating);

onMounted(() => {
    loadServices();
});

const loadServices = async () => {
    try {
        const [ratingsData, operatorsData] = await Promise.all([
            RatingService.getRatingsForVoter(operator.value.$id),
            OperatorService.listActive()
        ]);

        ratings.value = ratingsData.map(vote => {
            try {
                const parsedAttributes = vote.attributes ? JSON.parse(vote.attributes) : {};

                return {
                    ...vote,
                    ...parsedAttributes
                };
            } catch (e) {
                console.error("Erro ao processar atributos do voto:", vote.$id);
                return vote;
            }
        });

        const votedOperatorIds = ratings.value.map((vote) => vote.target.$id);

        operators.value = operatorsData.filter((op) => {
            const isMe = op.$id === operator.value.$id;
            const alreadyVoted = votedOperatorIds.includes(op.$id);
            return !isMe && !alreadyVoted;
        });

    } catch (error) {
        console.error("Erro ao carregar serviços:", error);
        toast.add({ severity: 'error', summary: 'Erro', detail: 'Falha ao carregar dados.' });
    } finally {
        loading.value = false;
    }
};

const ratingSchema = z.number({
    error: "Escolha quantas estrelas deseja votar"
})
    .min(1, "Mínimo 1")
    .max(5, "Máximo 5");

const voteSchema = z.object({
    target: z.string({ error: "Selecione um operador" }),
    ...Object.fromEntries(
        SKILL_ATTRIBUTES.map(({ field }) => [field, ratingSchema])
    )
});

const resolver = ref(zodResolver(voteSchema));

const availableOperators = computed(() => {
    if (selectedRating.value.$id) {
        return [selectedRating.value.selected] as IOperator[];
    }

    return operators.value;
});

const saveRating = async (values: Record<string, unknown>) => {
    const { target, ...attributes } = values as { target: string } & Record<string, number>;

    saving.value = true;
    try {
        const payload = {
            voter: operator.value.$id,
            target,
            attributes: JSON.stringify(attributes),
        };

        const response = await RatingService.upsert(selectedRating.value.$id, payload);

        const targetOperator = (operators.value.find(op => op.$id === target) || selectedRating.value.selected || response.target) as IOperator;

        const formattedResponse: IRating<IOperator, IOperator> = {
            ...response,
            ...attributes,
            voter: operator.value,
            target: targetOperator
        };

        const index = ratings.value.findIndex((item) => item.$id === response.$id);

        if (index !== -1) {
            ratings.value[index] = formattedResponse;
        } else {
            ratings.value.push(formattedResponse);
            operators.value = operators.value.filter(op => op.$id !== target);
        }

        toast.add({
            severity: "success",
            summary: "Voto Confirmado",
            detail: "As habilidades do operador foram atualizadas.",
            life: 3000,
        });

        hideDialog();
    } catch (error) {
        const err = error as Error;
        console.error("Erro ao salvar:", err);
        toast.add({ severity: "error", summary: "Erro", detail: err.message || "Falha ao registrar voto." });
    } finally {
        saving.value = false;
    }
};

const fields = computed<IFields[]>(() => [
    {
        name: "target",
        label: "Operador",
        component: Select,
        col: '12',
        props: {
            options: availableOperators.value,
            optionLabel: "codename",
            optionValue: "$id",
            filter: true,
        }
    },
    ...SKILL_ATTRIBUTES.map(({ field: name, header: label }) => {
        return {
            name, label, component: Rating, isRating: true, col: '6', props: { stars: 5 }
        }
    })
]);

const confirmDelete = (rating: IRating) => {
    confirm.require({
        message: 'Você tem certeza que deseja excluir este ratingo?',
        header: "Voto",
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
                await RatingService.delete(rating.$id);
                ratings.value = ratings.value.filter((item: IRating) => item.$id !== rating.$id);
                operators.value.push(rating.target as IOperator);

                toast.add({
                    severity: "success",
                    summary: "Sucesso",
                    detail: "Ratinge excluído com sucesso!",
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

const newRating = async () => {
    selectedRating.value = {} as IRating;
    ratingDialog.value = true;
};

const editRating = async (rating: IRating<IOperator, IOperator>) => {
    selectedRating.value = { ...rating, target: rating.target.$id, selected: rating.target };
    ratingDialog.value = true;
};

const hideDialog = () => {
    ratingDialog.value = false;
};

</script>