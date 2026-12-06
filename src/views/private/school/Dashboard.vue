<template>
  <div class="flex flex-col gap-4 p-4">
    <div v-if="isLoading" class="flex flex-col gap-4">
      <Skeleton width="100%" height="4rem" class="rounded-xl" />
      <div class="flex flex-wrap">
        <div class="flex-none p-2 w-full md:w-1/2 lg:w-1/3" v-for="i in manuals.length" :key="i">
          <Skeleton width="100%" height="15rem" class="rounded-xl" />
        </div>
      </div>
    </div>

    <div v-else class="flex flex-col gap-6">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="flex flex-col">
          <h1 class="text-2xl font-bold m-0 text-exd-heading">Escola {{ NAME }} - {{ semesterInfo.label }}</h1>
          <p class="text-exd-muted m-0 mt-1">{{ semesterDescription }}</p>
        </div>
        <div class="flex items-center gap-4">
          <div class="text-left md:text-right">
            <span class="text-xs text-exd-muted uppercase font-bold">Progresso Geral</span>
            <div class="text-xl font-bold text-exd-accent uppercase">{{ approvedModules }}/{{ modules.length }} Módulos
            </div>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap">
        <div v-for="module in modules" :key="module.category" class="flex-none p-2 w-full md:w-1/2 lg:w-1/3">
          <!-- a descrição cresce (flex 1): todos os cards ficam do mesmo tamanho e os botões alinhados na base -->
          <Card class="h-full shadow-3 rounded-xl flex flex-col"
            :pt="{ body: { class: 'flex-1' }, caption: { class: 'flex-1' }, subtitle: { class: 'flex-1' } }">

            <template #title>
              <div class="flex justify-between items-center">
                <div class="flex items-center gap-1">
                  <i :class="['text-2xl', module.icon]"></i>
                  <span class="text-2xl font-bold text-surface-800">{{ module.label }}</span>
                </div>
                <Tag :value="module.statusLabel" :severity="module.statusSeverity" rounded />
              </div>
            </template>

            <template #subtitle>
              <div class="min-h-3rem text-sm text-exd-muted leading-normal">
                {{ module.description }}
              </div>
            </template>

            <template #content>
              <div class="flex flex-col gap-2 mt-2">
                <div class="flex items-start justify-between text-sm text-exd-soft">
                  <div class="flex flex-col gap-2">
                    <span class="font-bold text-surface-800">Material de Estudo:</span>
                    <div class="flex flex-col">
                      <span class="text-exd-soft cursor-pointer py-1" role="button" tabindex="0" @click="openLink('courses')" @keydown.enter.prevent="openLink('courses')" @keydown.space.prevent="openLink('courses')">
                        <i class="ri-movie-line text-lg"></i> <span>Cursos</span>
                      </span>
                      <span role="button" tabindex="0" @click="openManual(module.url!)" @keydown.enter.prevent="openManual(module.url!)" @keydown.space.prevent="openManual(module.url!)" class="text-exd-soft cursor-pointer py-1">
                        <i class="ri-file-pdf-2-line text-lg"></i> <span>Manual</span>
                      </span>
                    </div>
                  </div>

                  <div v-if="module.attemptNumber > 0" class="flex items-center gap-2 text-exd-accent font-bold">
                    <span>Tentativas: {{ module.attemptNumber }}</span>
                  </div>
                </div>

                <div class="mt-2">
                  <div class="flex justify-between items-end text-exd-text mb-1">
                    <span class="text-xs font-bold">Nota da Avaliação</span>
                    <span class="text-xs font-bold uppercase"
                      :class="module.progress >= 70 ? 'text-green-500' : !module.progress ? 'text-exd-soft' : 'text-red-500'">
                      {{ module.progress }}% ({{ module.correct }}/{{ module.questionsCount }}) Acertos
                    </span>
                  </div>

                  <ProgressBar aria-label="Progresso do módulo" :value="module.progress" :showValue="false" class="h-2!" :pt="{
                    value: {
                      style: {
                        backgroundColor: module.progress >= 70 ? 'var(--p-green-500)' : 'var(--p-red-500)'
                      }
                    }
                  }" />
                </div>
              </div>
            </template>

            <template #footer>
              <div class="flex gap-2 w-full pt-4">

                <Button v-if="module.canTakeTest"
                  :label="readiness.force ? 'Recuperação Bloqueada' : module.buttonLabel"
                  :icon="readiness.force ? 'ri-lock-line' : 'ri-edit-2-line'" class="grow"
                  :severity="readiness.color === 'secondary' ? undefined : readiness.color" :disabled="readiness.force" @click="openTest(module.category)" />

                <Button v-else label="Prova" icon="ri-medal-line" severity="success" class="grow"
                  @click="openTest(module.category, module.id)" />

                <Button aria-label="Ler Manual" icon="ri-book-read-line" severity="secondary" outlined class="btn-field" v-tooltip.top="'Ler Manual'"
                  :disabled="!module.url" @click="openManual(module.url!)" />
              </div>
            </template>

          </Card>
        </div>
      </div>

      <!-- Histórico de Avaliações por Semestre -->
      <div v-if="history.length > 0" class="flex flex-col gap-4 mt-6">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <i class="ri-history-line text-2xl text-exd-accent"></i>
            <h2 class="text-xl font-bold m-0 text-exd-text">Histórico de Avaliações por Semestre</h2>
          </div>
        </div>

        <Card class="shadow-3 rounded-xl">
          <template #content>
            <div class="flex flex-col gap-6">
              <div v-for="(group, semesterLabel) in groupedHistory" :key="semesterLabel" class="flex flex-col gap-4">
                <div class="flex items-center gap-2 pb-2 border-b border-exd-border">
                  <i class="ri-calendar-event-line text-lg text-exd-accent"></i>
                  <span class="font-bold text-lg text-exd-text">Semestre {{ semesterLabel }}</span>
                  <Tag :value="`${group.length} Prova(s)`" severity="secondary" rounded class="text-xs" />
                </div>

                <div class="flex flex-wrap">
                  <div v-for="item in group" :key="item.$id" class="flex-none p-2 w-full md:w-1/2 lg:w-1/3">
                    <div role="button" tabindex="0" @click="openTest(item.category, item.$id)" @keydown.enter.prevent="openTest(item.category, item.$id)" @keydown.space.prevent="openTest(item.category, item.$id)"
                      class="flex justify-between items-center p-4 rounded-border border border-exd-border bg-exd-bg hover:border-exd-accent cursor-pointer transition-[background-color,border-color,color] duration-300 shadow-1">
                      <div class="flex flex-col gap-1">
                        <div class="flex items-center gap-2">
                          <span class="font-bold text-surface-800">{{ getModuleLabel(item.category) }}</span>
                          <span class="text-xs text-exd-muted">Tentativa #{{ item.attempt_number || 1 }}</span>
                        </div>
                        <span class="text-xs text-exd-muted"><i class="ri-time-line"></i> {{ dayjs(item.completed_at).format("DD/MM/YYYY HH:mm") }}</span>
                      </div>
                      <div class="flex items-center gap-2">
                        <Tag :value="`${item.percentage ?? 0}%`" :severity="(item.percentage ?? 0) >= 70 ? 'success' : 'danger'" rounded />
                        <i class="ri-arrow-right-s-line text-xl text-exd-muted"></i>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </Card>
      </div>

    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import dayjs from "dayjs";
import { Card, Tag, Button, ProgressBar, Skeleton } from "primevue";
import { findNavItemByKey, openLink } from "@/constants/navigation";
import { useOperator } from "@/composables/useOperator";
import { SchoolService, type IReadinessLevel, type ISchoolAnswer, type ISemester, SCHOOL_CATEGORIES, type SchoolCategory } from "@/services/school";
import { NAME } from "@/constants/airsoft";

const router = useRouter();
const { operator } = useOperator();

const isLoading = ref(true);
const semesterInfo = ref<ISemester>({} as ISemester);
const readiness = ref<IReadinessLevel>({ color: 'secondary', message: '', force: false });

const userAnswers = ref<ISchoolAnswer[]>([]);
const history = ref<ISchoolAnswer[]>([]);

const getAttemptSemester = (completedAt?: string | Date | null): string => {
  if (!completedAt) return semesterInfo.value.label;
  return SchoolService.getSemesterInfo(completedAt).label;
};

const groupedHistory = computed(() => {
  const groups: Record<string, ISchoolAnswer[]> = {};
  for (const item of history.value) {
    const sem = getAttemptSemester(item.completed_at);
    if (!groups[sem]) groups[sem] = [];
    groups[sem].push(item);
  }
  return groups;
});

const getModuleLabel = (category: SchoolCategory) => {
  return modules.value.find(m => m.category === category)?.label;
};

onMounted(async () => {
  try {
    isLoading.value = true;

    const info = SchoolService.getSemesterInfo();
    semesterInfo.value = info;

    const { all } = await SchoolService.getAnswers(operator.value.$id, SCHOOL_CATEGORIES);
    userAnswers.value = SchoolService.filterSemester(all);
    history.value = all;

    // em dia = aprovado (70%) em todas as categorias; fazer a prova e reprovar não conta
    const hasCompletedAll = SchoolService.getMissingCertificationsFromAnswers(userAnswers.value).length === 0;

    readiness.value = SchoolService.getIReadinessLevel(info.daysRemaining, hasCompletedAll, info.isRecoveryPeriod);
  } catch (error) {
    console.error("Erro ao carregar dados da Academia:", error);
  } finally {
    isLoading.value = false;
  }
});

const semesterDescription = computed(() => {
  const info = semesterInfo.value;

  if (!info.label) return "Carregando informações do ciclo...";

  if (info.daysRemaining > 0) {
    const diaString = info.daysRemaining === 1 ? 'dia' : 'dias';
    return `Faltam ${info.daysRemaining} ${diaString} para o encerramento das avaliações do ${info.semester}º semestre.`;
  }

  if (info.daysRemaining === 0) {
    return `Atenção: Hoje é o último dia do ${info.semester}º semestre!`;
  }

  return `O ciclo de avaliações do ${info.semester}º semestre foi encerrado.`;
});

const approvedModules = computed(() => {
  return modules.value.filter(m => m.statusLabel === 'Aprovado').length;
})

const manuals = computed(() => findNavItemByKey("manuals"));

const modules = computed(() => {
  return manuals.value.map(({ category, label, icon, url, description }) => {
    const summary = SchoolService.summarizeCategory(userAnswers.value, category as SchoolCategory);
    const answer = summary.best;

    const progressInfo = {
      progress: 0,
      statusLabel: "Pendente",
      statusSeverity: "warning",
      canTakeTest: true,
      buttonLabel: "Iniciar Prova",
      attemptNumber: summary.attempts,
      questionsCount: 0,
      score: 0,
      correct: 0
    };

    if (answer) {
      const percentage = answer.percentage || 0;
      progressInfo.progress = percentage;
      progressInfo.questionsCount = answer.answers?.length || answer.questions?.length || 0;
      progressInfo.score = answer.score || 0;
      progressInfo.correct = answer.correct ?? Math.round((percentage / 100) * (answer.questions?.length || 10));

      if (summary.approved) {
        progressInfo.statusLabel = "Aprovado";
        progressInfo.statusSeverity = "success";
        progressInfo.canTakeTest = false;
      } else {
        progressInfo.statusLabel = "Reprovado";
        progressInfo.statusSeverity = "danger";
        // duas chances por semestre; esgotadas, só a recuperação regulariza
        progressInfo.canTakeTest = summary.canRetry;
        progressInfo.buttonLabel = "Refazer Prova";
      }
    } else if (readiness.value.force) {
      progressInfo.statusLabel = "Bloqueado";
      progressInfo.statusSeverity = "danger";
      progressInfo.canTakeTest = false;
    }

    return {
      id: answer?.$id,
      category,
      label,
      icon,
      description,
      url,
      ...progressInfo
    };
  });
});

const openManual = (url: string) => {
  if (typeof url === "string") window.open(url, "_blank");
};

const openTest = (category: string, id?: string) => {
  router.push({
    name: 'school-quiz',
    params: { category, id }
  });
};

</script>

<style scoped>
:deep(.p-progressbar-danger .p-progressbar-value) {
  background-color: var(--red-500) !important;
}
</style>