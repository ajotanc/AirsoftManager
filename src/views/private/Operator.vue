<template>
    <div class="flex flex-wrap flex-1 justify-center">
        <OperatorSkeleton v-if="loading" />
        <div v-else-if="operator.codename" class="flex-none p-2 w-full md:w-1/3">
            <Level :operator="operator" detail />
            <div class="card">
                <Tabs value="0">
                    <TabList>
                        <Tab value="0"><i class="ri-function-line"></i></Tab>
                        <Tab value="1"><i class="ri-account-box-line"></i></Tab>
                        <Tab value="2"><i class="ri-trophy-line"></i></Tab>
                    </TabList>
                    <TabPanels>
                        <TabPanel value="0">
                            <Empty label="Nenhuma foto encontrada." icon="ri-multi-image-line" />
                        </TabPanel>
                        <TabPanel value="1">
                            <StatsCard v-model:operator="operator" />
                        </TabPanel>
                        <TabPanel value="2">
                            <BadgesList v-model:operator="operator" />
                        </TabPanel>
                    </TabPanels>
                </Tabs>
            </div>
        </div>
        <Empty v-else label="Operador não encontrado." icon="ri-user-line" />
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { OperatorService, type IOperator } from '@/services/operator';
import Level from '@/components/operators/Level.vue';
import Empty from '@/components/Empty.vue';
import StatsCard from '@/components/gamification/StatsCard.vue';
import OperatorSkeleton from '@/components/skeleton/OperatorSkeleton.vue';

const route = useRoute();
const operator = ref<IOperator>({} as IOperator);
const loading = ref(true);

onMounted(async () => {
    const username = route.params.username?.toString().trim();

    if (!username) return;

    try {
        operator.value = (await OperatorService.getByUsername(username)) ?? ({} as IOperator);
    } catch (error) {
        console.error("Erro ao carregar operador:", error);
    } finally {
        loading.value = false; // sem isto o skeleton fica na tela para sempre quando a busca falha
    }
});

</script>