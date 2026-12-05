<template>
  <div class="flex flex-column align-items-center p-3">
    <div v-if="loading" class="flex justify-content-center align-items-center">
      <ProgressSpinner />
    </div>

    <template v-else>
      <div class="w-full mb-4 text-left">
        <h1 class="text-4xl font-black uppercase m-0 text-primary tracking-tight">
          Avaliação: {{ category }}
        </h1>

        <div class="flex flex-column gap-2">
          <p class="text-700 m-0 line-height-3">
            Esta etapa valida a sua prontidão técnica e garante o alinhamento com os padrões da nossa unidade.
            Para assegurar a integridade da certificação, dispõe de <strong>duas oportunidades</strong> para atingir a
            pontuação necessária.
            Siga ao seu ritmo e boa sorte.
          </p>
          <SchoolBadges class="mt-2" />
          <q class="font-italic p-1 mt-1 border-left-3 border-surface-400 text-400 text-sm">O conhecimento da regra é a maior
            arma que o ser humano pode obter.</q>
        </div>
      </div>

      <div v-if="isFinished" class="w-full mb-3 p-3 border-round-xl bg-primary text-white shadow-3 text-center">
        <h2 class="m-0 text-2xl">Avaliação Concluída!</h2>
        <div class="text-4xl font-bold my-2">Nota: {{ finalGrade.toFixed(1) }}</div>
        <p class="m-0">Você acertou {{ correctCount }} de {{ questions.length }} questões</p>

        <div class="mt-3 flex flex-column md:flex-row justify-content-center gap-2">
          <Button label="Sair" icon="pi pi-home" severity="secondary" @click="$router.push('/administrative/school')" />
        </div>
      </div>

      <div class="w-full card shadow-3 p-0 overflow-hidden border-round-xl">
        <Stepper v-model:value="activeStep">
          <StepPanels>
            <StepPanel v-for="(question, index) in questions" :key="question.$id" :value="index">
              <div class="p-3 bg-card">
                <div
                  class="flex flex-column md:flex-row md:justify-content-between align-items-start md:align-items-center gap-2">
                  <Tag :value="`Questão ${index + 1} de ${questions.length}`"
                    :severity="difficulty[question.difficulty]" class="uppercase" />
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

                  <label :for="`Q${index}O${optionIndex}`" class="ml-2 flex-1 text-lg">{{ option }}</label>
                </div>

                <div class="flex justify-content-between pt-3">
                  <Button label="Voltar" v-if="index > 0" severity="secondary" icon="pi pi-arrow-left"
                    @click="activeStep--" />
                  <div v-else></div>

                  <Button v-if="index < questions.length - 1" label="Próxima" icon="pi pi-arrow-right" iconPos="right"
                    @click="activeStep++" />

                  <Button v-else label="Finalizar" icon="pi pi-check" severity="success" @click="saveQuiz" :loading="submitting"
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
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { SchoolService, SCHOOL_CATEGORIES, SCHOOL_MAX_ATTEMPTS, type ISchoolAnswer, type ISchoolQuestion, type SchoolCategory } from '@/services/school';
import { GeneralError } from '@/services/general';
import { useOperator } from '@/composables/useOperator';
import { useToast, ProgressSpinner, Stepper, StepPanels, StepPanel, Tag, RadioButton, Button } from 'primevue';
import SchoolBadges from '@/components/school/SchoolBadges.vue';


const route = useRoute();
const router = useRouter();
const toast = useToast();
const { authStore } = useOperator();

const category = ref(route.params.category as SchoolCategory);

const loading = ref(true);
const submitting = ref(false);
const isFinished = ref(false);

const attempts = ref(0);
const activeStep = ref(0);

const questions = ref<ISchoolQuestion[]>([]);
const examId = ref('');

const finalGrade = ref(0);
const correctCount = ref(0);

const selectedAnswer = ref<ISchoolAnswer>({} as ISchoolAnswer);
const answers = ref<string[]>([]);
// resposta certa de cada questão: só chega do servidor depois que a prova é corrigida
const keys = ref<string[]>([]);

const answeredCount = computed(() => Object.keys(answers.value).length);

const difficulty: Record<string, string> = {
  easy: "success",
  medium: "warn",
  hard: "danger"
};

onMounted(() => {
  loadServices();
});

const leave = (summary: string, detail: string) => {
  toast.add({ severity: "info", summary, detail, life: 5000 });
  router.replace('/administrative/school');
};

const loadServices = async () => {
  loading.value = true;
  try {
    const rowId = route.params.id as string;

    if (rowId) {
      // revisão de uma prova já feita
      selectedAnswer.value = await SchoolService.getAnswer(rowId);

      answers.value = selectedAnswer.value.answers as string[];
      questions.value = selectedAnswer.value.questions as ISchoolQuestion[];
      keys.value = selectedAnswer.value.keys ?? questions.value.map((q) => q.correct_option ?? '');
      attempts.value = selectedAnswer.value.attempt_number;

      const { correct, score } = SchoolService.calculateScore(selectedAnswer.value);
      correctCount.value = correct;
      finalGrade.value = score;
      isFinished.value = true;
    } else {
      if (!SCHOOL_CATEGORIES.includes(category.value)) {
        leave("Módulo inválido", "Escolha um módulo da escola.");
        return;
      }

      // o servidor sorteia as questões (sem gabarito) e recusa quem já foi aprovado ou esgotou as tentativas
      const exam = await SchoolService.startExam({ mode: 'category', category: category.value });
      examId.value = exam.examId;
      questions.value = exam.questions as unknown as ISchoolQuestion[];
      isFinished.value = false;
      answers.value = [];
    }
  } catch (error) {
    console.error("Erro ao carregar:", error);
    if (error instanceof GeneralError && ['already_approved', 'attempts_exhausted', 'nothing_pending'].includes(error.code)) {
      leave(error.code === 'already_approved' ? "Módulo já aprovado" : "Tentativas esgotadas", error.message);
    } else {
      toast.add({ severity: "error", summary: "Erro", detail: error instanceof GeneralError ? error.message : "Não foi possível abrir a prova.", life: 4000 });
      router.replace('/administrative/school');
    }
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

const saveQuiz = async () => {
  submitting.value = true;

  try {
    const response = await SchoolService.submitExam(
      examId.value,
      Object.fromEntries(questions.value.map((question, index) => [question.$id, answers.value[index] ?? '']))
    );
    const result = response.results[0]!;

    keys.value = result.keys;
    correctCount.value = result.correct;
    finalGrade.value = result.score;
    attempts.value = result.attempt;
    isFinished.value = true;
    activeStep.value = 0;

    // XP e insígnias já foram atualizados pelo servidor ao corrigir; aqui só recarrega o operador
    await authStore.fetchOperator();

    toast.add({
      severity: result.passed ? "success" : "warn",
      summary: result.passed ? "Aprovado!" : "Prova salva",
      detail: result.passed
        ? `Prova salva e +${response.xp} XP concedidos!`
        : `Nota abaixo de 7. Você ainda tem ${Math.max(SCHOOL_MAX_ATTEMPTS - result.attempt, 0)} tentativa(s) neste módulo.`,
      life: 4000
    });
  } catch (error) {
    console.error("Erro ao enviar a prova:", error);
    toast.add({ severity: "error", summary: "Erro", detail: error instanceof GeneralError ? error.message : "Falha ao registrar.", life: 4000 });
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