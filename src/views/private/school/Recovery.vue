<template>
  <div class="flex flex-column align-items-center p-3">
    <div v-if="loading" class="flex justify-content-center align-items-center">
      <ProgressSpinner />
    </div>

    <template v-else>
      <div class="w-full mb-4 text-left">
        <h1 class="text-4xl font-black uppercase m-0 text-primary tracking-tight">
          Avaliação de Recuperação
        </h1>

        <div class="flex flex-column gap-2 mt-2">
          <p class="text-700 m-0 line-height-3">
            Esta avaliação abrange <strong>{{ questions.length }} questões</strong>, {{ questionsCategory }} de cada
            módulo pendente ({{ pendingLabels }}).
            Você precisa atingir no mínimo <strong>70% de aproveitamento em cada módulo
              ({{ Math.ceil(questionsCategory * 0.7) }} acertos de {{ questionsCategory }})</strong> para regularizar
            e liberar seu acesso ao sistema.
          </p>
          <div class="flex align-items-center gap-2 mt-2">
            <SchoolBadges timeText="Leva 10 a 15 min" xpText="Ganhe +300 XP" />
            <Tag v-if="currentAttemptNumber > 1" :value="`Tentativa #${currentAttemptNumber}`" severity="warn" rounded />
          </div>
          <q class="font-italic p-1 mt-1 border-left-3 border-surface-400 text-400 text-sm">O conhecimento da regra é a maior
            arma que o ser humano pode obter.</q>
        </div>
      </div>

      <div v-if="isFinished" class="w-full mb-3 p-4 border-round-xl text-white shadow-3 text-center"
        :class="isApproved ? 'bg-green-600' : 'bg-red-600'">
        <h2 class="m-0 text-2xl font-bold">
          {{ isApproved ? 'Aprovado na Recuperação!' : 'Nota Insuficiente' }}
        </h2>
        <div class="text-4xl font-black my-2">Nota: {{ finalGrade.toFixed(1) }}</div>
        <p class="m-0 text-lg">Você acertou {{ correctCount }} de {{ questions.length }} questões ({{ percentageScore
        }}%)</p>
        <ul class="list-none p-0 mt-3 mb-0 flex flex-column gap-1 text-sm">
          <li v-for="item in categoryResults" :key="item.category">
            <strong class="uppercase">{{ item.category }}</strong>: {{ item.correct }}/{{ item.total }} ({{ item.percentage }}%)
            <i :class="item.percentage >= 70 ? 'ri-check-line' : 'ri-close-line'" role="img"
              :aria-label="item.percentage >= 70 ? 'aprovado' : 'reprovado'"></i>
          </li>
        </ul>
        <p v-if="!isApproved" class="mt-2 mb-0 text-sm opacity-90">
          É necessário acertar no mínimo 70% em cada módulo pendente para ser aprovado.
        </p>

        <div class="mt-4 flex flex-column md:flex-row justify-content-center gap-2">
          <Button v-if="isApproved" label="Sair" icon="pi pi-home" severity="secondary"
            @click="$router.push('/dashboard')" />
          <Button v-else label="Tentar Novamente" icon="pi pi-refresh" severity="secondary" @click="loadServices" />
        </div>
      </div>

      <div class="w-full card shadow-3 p-0 overflow-hidden border-round-xl">
        <Stepper v-model:value="activeStep">
          <StepPanels>
            <StepPanel v-for="(question, index) in questions" :key="question.$id || index" :value="index">
              <div class="p-3 bg-card">
                <div class="flex flex-wrap md:flex-row justify-content-between align-items-center gap-2 mb-3">
                  <div class="flex align-items-center gap-2">
                    <Tag :value="`Questão ${index + 1} de ${questions.length}`"
                      :severity="difficulty[question.difficulty]" class="uppercase font-bold" />
                    <Tag :value="question.category.toUpperCase()" severity="info" class="uppercase font-bold" />
                  </div>
                  <Tag :value="question.type" :severity="difficulty[question.difficulty]" class="uppercase" />
                </div>

                <div class="text-xl font-bold line-height-3 text-900 white-space-pre-line my-3">
                  {{ question.text }}
                </div>

                <div v-for="(option, optionIndex) in question.options" :key="optionIndex"
                  class="flex align-items-center p-3 mb-2 border-1 border-round-lg transition-colors" :class="[
                    !isFinished && answers[index] === option ? 'border-primary bg-primary-100 cursor-pointer' : '',
                    !isFinished ? 'hover:surface-100 hover:text-primary cursor-pointer border-surface-300' : 'cursor-default',
                    isFinished && option === keys[index] ? 'correct bg-green-100 border-green-500 text-green-900' : '',
                    isFinished && option !== keys[index] && answers[index] === option ? 'incorrect bg-red-100 border-red-500 text-red-900' : '',
                    isFinished && option !== keys[index] && answers[index] !== option ? 'opacity-50 border-surface-300' : ''
                  ]" @click="handleClick(index, option)">

                  <RadioButton :inputId="`Q${index}O${optionIndex}`" :disabled="isFinished" :value="option"
                    :modelValue="answers[index]" />

                  <label :for="`Q${index}O${optionIndex}`" class="ml-2 flex-1 text-lg cursor-pointer">{{ option
                  }}</label>
                </div>

                <div class="flex justify-content-between pt-3">
                  <Button label="Voltar" v-if="index > 0" severity="secondary" icon="pi pi-arrow-left"
                    @click="activeStep--" />
                  <div v-else></div>

                  <Button v-if="index < questions.length - 1" label="Próxima" icon="pi pi-arrow-right" iconPos="right"
                    @click="activeStep++" />

                  <Button v-else label="Finalizar Recuperação" icon="pi pi-check" severity="success"
                    @click="saveRecovery" :loading="submitting"
                    :disabled="!answers[index] || answeredCount !== questions.length || isFinished" />
                </div>
              </div>
            </StepPanel>
          </StepPanels>
        </Stepper>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { SchoolService, type ISchoolQuestion, type SchoolCategory } from '@/services/school';
import { GeneralError } from '@/services/general';
import { useRouter } from 'vue-router';
import { useOperator } from '@/composables/useOperator';
import { useToast, ProgressSpinner, Stepper, StepPanels, StepPanel, Tag, RadioButton, Button } from 'primevue';
import SchoolBadges from '@/components/school/SchoolBadges.vue';

const router = useRouter();
const toast = useToast();
const { authStore } = useOperator();

const loading = ref(true);
const submitting = ref(false);
const isFinished = ref(false);
const isApproved = ref(false);

const activeStep = ref(0);
const questions = ref<ISchoolQuestion[]>([]);
const examId = ref('');

const finalGrade = ref(0);
const correctCount = ref(0);
const percentageScore = ref(0);
const attemptNumber = ref(1);

const answers = ref<string[]>([]);
// resposta certa de cada questão: só chega do servidor depois que a prova é corrigida
const keys = ref<string[]>([]);
const missingCategories = ref<SchoolCategory[]>([]);
const categoryResults = ref<{ category: SchoolCategory; correct: number; total: number; percentage: number }[]>([]);

const answeredCount = computed(() => Object.keys(answers.value).length);
const questionsCategory = computed(() => Math.floor(questions.value.length / Math.max(missingCategories.value.length, 1)));
const pendingLabels = computed(() => missingCategories.value.map((c) => c.toUpperCase()).join(', '));
const currentAttemptNumber = computed(() => attemptNumber.value);

const difficulty: Record<string, string> = {
  easy: "success",
  medium: "warn",
  hard: "danger"
};

onMounted(() => {
  loadServices();
});

const loadServices = async () => {
  loading.value = true;
  isFinished.value = false;
  isApproved.value = false;
  activeStep.value = 0;
  answers.value = [];
  keys.value = [];
  categoryResults.value = [];

  try {
    // o servidor sorteia só os módulos pendentes (sem gabarito) e recusa quem não tem pendência
    const exam = await SchoolService.startExam({ mode: 'recovery' });
    examId.value = exam.examId;
    missingCategories.value = exam.categories;
    questions.value = exam.questions as unknown as ISchoolQuestion[];
  } catch (error) {
    console.error("Erro ao carregar prova de recuperação:", error);

    if (error instanceof GeneralError && error.code === 'nothing_pending') {
      toast.add({ severity: "info", summary: "Sem pendências!", detail: "Você já realizou todas as avaliações deste semestre.", life: 4000 });
      router.push('/administrative/school');
      return;
    }

    toast.add({ severity: "error", summary: "Erro", detail: error instanceof GeneralError ? error.message : "Falha ao carregar questões de recuperação.", life: 4000 });
  } finally {
    loading.value = false;
  }
};

const handleClick = (questionIndex: number, optionValue: string) => {
  if (isFinished.value) return;

  answers.value[questionIndex] = optionValue;

  if (questionIndex < questions.value.length - 1) {
    setTimeout(() => {
      if (activeStep.value === questionIndex) {
        activeStep.value++;
      }
    }, 250);
  }
};

const saveRecovery = async () => {
  submitting.value = true;

  try {
    // cada módulo é certificado separadamente; o servidor corrige, grava uma prova por módulo e dá o XP
    const response = await SchoolService.submitExam(
      examId.value,
      Object.fromEntries(questions.value.map((question, index) => [question.$id, answers.value[index] ?? '']))
    );

    // a ordem da resposta é por módulo; reordena as chaves na ordem das questões exibidas
    keys.value = questions.value.map((question, index) => {
      const result = response.results.find((item) => item.category === question.category)!;
      const position = questions.value.slice(0, index).filter((other) => other.category === question.category).length;
      return result.keys[position] ?? '';
    });

    categoryResults.value = response.results.map((item) => ({ category: item.category, correct: item.correct, total: item.total, percentage: item.percentage }));
    correctCount.value = response.results.reduce((sum, item) => sum + item.correct, 0);
    const total = response.results.reduce((sum, item) => sum + item.total, 0);
    finalGrade.value = total ? (correctCount.value / total) * 10 : 0;
    percentageScore.value = total ? Math.round((correctCount.value / total) * 100) : 0;
    attemptNumber.value = Math.max(...response.results.map((item) => item.attempt));
    isApproved.value = response.approved;
    isFinished.value = true;
    activeStep.value = 0;

    // atualiza o operador (provas do semestre liberam ou não o acesso) e as insígnias
    await authStore.fetchOperator();

    if (response.approved) {
      toast.add({
        severity: "success",
        summary: "Aprovado na Recuperação!",
        detail: `Sua prova foi registrada com sucesso, +${response.xp} XP concedidos e seu acesso foi liberado.`,
        life: 5000
      });
    } else {
      toast.add({
        severity: "warn",
        summary: "Nota Insuficiente",
        detail: "Você precisa de no mínimo 70% de acertos em cada módulo pendente para regularizar seu acesso.",
        life: 5000
      });
    }
  } catch (error) {
    console.error("Erro ao salvar recuperação:", error);
    toast.add({ severity: "error", summary: "Erro", detail: error instanceof GeneralError ? error.message : "Falha ao registrar prova de recuperação.", life: 4000 });
  } finally {
    submitting.value = false;
  }
};
</script>

<style scoped>
:deep(.correct .p-radiobutton-checked .p-radiobutton-box) {
  background-color: var(--p-green-300) !important;
}

:deep(.incorrect .p-radiobutton-checked .p-radiobutton-box) {
  background-color: var(--p-red-300) !important;
}

:deep(.correct .p-radiobutton-checked .p-radiobutton-icon) {
  background-color: var(--p-green-900) !important;
  border-radius: 50%;
}

:deep(.incorrect .p-radiobutton-icon) {
  background-color: var(--p-red-900) !important;
  border-radius: 50%;
}
</style>