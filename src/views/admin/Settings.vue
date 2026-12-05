<template>
  <div class="settings" aria-labelledby="settings-title">
    <header class="settings-header">
      <div class="settings-header__icon" aria-hidden="true"><i class="ri-settings-4-line"></i></div>
      <div class="settings-header__text">
        <h1 id="settings-title" class="settings-header__title">Configurações do sistema</h1>
        <p class="settings-header__subtitle">
          Valem para toda a equipe e são aplicadas assim que você salvar.
          <span v-if="updatedAt"> Última alteração em {{ updatedAt }}.</span>
        </p>
      </div>
    </header>

    <div v-if="loading" class="settings-skeleton" aria-busy="true" aria-live="polite">
      <Skeleton v-for="n in 4" :key="n" height="9rem" border-radius="12px" />
    </div>

    <form v-else class="settings-form" novalidate @submit.prevent="save">
      <!-- Equipe e financeiro -->
      <section class="settings-card" aria-labelledby="sec-team">
        <div class="settings-card__head">
          <i class="ri-team-line" aria-hidden="true"></i>
          <div>
            <h2 id="sec-team" class="settings-card__title">Equipe e financeiro</h2>
            <p class="settings-card__hint">Nome exibido, mensalidade e regras de inadimplência.</p>
          </div>
        </div>
        <div class="settings-fields">
          <div class="settings-field settings-field--wide">
            <FloatLabel variant="in">
              <InputText id="team_name" v-model="form.team_name" fluid autocomplete="organization" />
              <label for="team_name">Nome da equipe</label>
            </FloatLabel>
          </div>
          <div class="settings-field">
            <FloatLabel variant="in">
              <InputNumber inputId="monthly_fee" v-model="form.monthly_fee" mode="currency" currency="BRL" locale="pt-BR"
                :min="0" fluid aria-describedby="monthly_fee_error" :invalid="!!errors.monthly_fee" />
              <label for="monthly_fee">Mensalidade</label>
            </FloatLabel>
            <small v-if="errors.monthly_fee" id="monthly_fee_error" class="settings-error" role="alert">
              {{ errors.monthly_fee }}
            </small>
          </div>
          <div class="settings-field">
            <FloatLabel variant="in">
              <InputNumber inputId="max_pending_payments" v-model="form.max_pending_payments" suffix=" mensalidade(s)"
                :min="0" :max="24" fluid aria-describedby="max_pending_hint" :invalid="!!errors.max_pending_payments" />
              <label for="max_pending_payments">Tolerância de inadimplência</label>
            </FloatLabel>
            <small id="max_pending_hint" class="settings-hint" :class="{ 'settings-error': errors.max_pending_payments }">
              {{ errors.max_pending_payments || 'Acima disso o operador é levado à tela de pagamentos.' }}
            </small>
          </div>
          <div class="settings-field">
            <FloatLabel variant="in">
              <DatePicker inputId="registration_start_date" v-model="registrationDate" showIcon iconDisplay="input"
                showButtonBar variant="outlined" fluid :invalid="!!errors.registration_start_date"
                :pt="{ pcInputText: { root: { 'aria-describedby': 'registration_hint' } } }" />
              <label for="registration_start_date">Início das inscrições</label>
            </FloatLabel>
            <small id="registration_hint" class="settings-hint" :class="{ 'settings-error': errors.registration_start_date }">
              {{ errors.registration_start_date || 'Digite (dd/mm/aaaa) ou escolha no calendário. Antes dessa data o cadastro fica fechado.' }}
            </small>
          </div>
        </div>
      </section>

      <!-- Bases -->
      <section class="settings-card" aria-labelledby="sec-bases">
        <div class="settings-card__head">
          <i class="ri-map-pin-2-line" aria-hidden="true"></i>
          <div>
            <h2 id="sec-bases" class="settings-card__title">Bases do jogo</h2>
            <p class="settings-card__hint">Coordenadas (latitude, longitude) usadas no mapa tático.</p>
          </div>
        </div>
        <div class="settings-fields">
          <div v-for="base in bases" :key="base.key" class="settings-field">
            <FloatLabel variant="in">
              <IconField>
                <InputText :id="base.key" v-model="form[base.key]" fluid inputmode="decimal" />
                <InputIcon class="settings-field__locate">
                  <Button type="button" icon="ri-crosshair-2-line" text rounded size="small" severity="secondary" :loading="isGpsLoading"
                    :aria-label="`Usar minha posição atual como ${base.label}`" v-tooltip.top="'Usar minha posição atual'"
                    @click="useCurrentPosition(base.key)" />
                </InputIcon>
              </IconField>
              <label :for="base.key">{{ base.label }}</label>
            </FloatLabel>
          </div>
        </div>
      </section>

      <!-- Equipes internas -->
      <section class="settings-card" aria-labelledby="sec-teams">
        <div class="settings-card__head">
          <i class="ri-shield-user-line" aria-hidden="true"></i>
          <div>
            <h2 id="sec-teams" class="settings-card__title">Equipes do jogo interno</h2>
            <p class="settings-card__hint">Um operador só pode estar em uma lista por vez.</p>
          </div>
        </div>
        <div class="settings-fields">
          <div class="settings-field settings-field--wide settings-toggle-row">
            <div class="settings-toggle-row__text">
              <label for="split_teams" class="settings-toggle-row__label">Separar em equipes</label>
              <span id="split_teams_desc" class="settings-hint">Divide os presentes nas listas abaixo durante o jogo.</span>
            </div>
            <ToggleSwitch inputId="split_teams" v-model="form.split_teams" aria-describedby="split_teams_desc" />
          </div>
          <div v-for="list in lists" :key="list.key" class="settings-field" :class="{ 'settings-field--wide': list.wide }">
            <FloatLabel variant="in">
              <MultiSelect :inputId="list.key" :ariaLabelledby="`${list.key}_label`" v-model="form[list.key]"
                :options="optionsFor(list.key)" optionLabel="codename" optionValue="$id" display="chip" filter
                :maxSelectedLabels="3" fluid />
              <label :id="`${list.key}_label`" :for="list.key">{{ list.label }}</label>
            </FloatLabel>
            <small class="settings-hint">{{ form[list.key].length }} escalado(s)</small>
          </div>
        </div>
      </section>

      <!-- Recursos -->
      <section class="settings-card" aria-labelledby="sec-features">
        <div class="settings-card__head">
          <i class="ri-toggle-line" aria-hidden="true"></i>
          <div>
            <h2 id="sec-features" class="settings-card__title">Módulos e recursos</h2>
            <p class="settings-card__hint">Liga ou desliga partes do sistema para todos os operadores.</p>
          </div>
        </div>
        <ul class="settings-toggles">
          <li v-for="feature in features" :key="feature.key" class="settings-toggle-row">
            <div class="settings-toggle-row__text">
              <label :for="feature.key" class="settings-toggle-row__label">{{ feature.label }}</label>
              <span :id="`${feature.key}_desc`" class="settings-hint">{{ feature.description }}</span>
            </div>
            <div class="settings-toggle-row__control">
              <span class="settings-toggle-row__state" aria-hidden="true">{{ form[feature.key] ? 'Ativo' : 'Inativo' }}</span>
              <ToggleSwitch :inputId="feature.key" v-model="form[feature.key]" :aria-describedby="`${feature.key}_desc`" />
            </div>
          </li>
        </ul>
      </section>

      <div class="settings-bar" :class="{ 'settings-bar--visible': dirty }" role="region" aria-label="Salvar alterações">
        <span class="settings-bar__text" aria-live="polite">
          {{ dirty ? 'Você tem alterações não salvas.' : '' }}
        </span>
        <div class="settings-bar__actions">
          <Button type="button" label="Descartar" severity="secondary" outlined :disabled="!dirty || saving"
            @click="discard" />
          <Button type="submit" label="Salvar" icon="pi pi-check" aria-label="Salvar configurações" :loading="saving" :disabled="!dirty" />
        </div>
      </div>
    </form>

    <RolesManager v-if="authStore.can('roles.manage')" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from "vue";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputNumber from "primevue/inputnumber";
import DatePicker from "primevue/datepicker";
import ToggleSwitch from "primevue/toggleswitch";
import MultiSelect from "primevue/multiselect";
import Skeleton from "primevue/skeleton";
import { SettingsService, type ISetting } from "@/services/settings";
import { OperatorService, type IOperator } from "@/services/operator";
import { useSettingsStore } from "@/stores/settings";
import { useGps } from "@/composables/useGps";
import { useOperator } from "@/composables/useOperator";
import RolesManager from "@/components/settings/RolesManager.vue";
import { parseRegistrationDate } from "@/functions/utils";

dayjs.extend(customParseFormat);

const { authStore } = useOperator();

type TeamKey = "blue_team" | "yellow_team" | "rangers";
type BaseKey = "blue_base" | "yellow_base";
type FeatureKey = "tactical_map" | "global_map" | "tournament_active" | "recruitment_open";

interface SettingsForm {
  team_name: string;
  monthly_fee: number | null;
  max_pending_payments: number | null;
  registration_start_date: string;
  blue_base: string;
  yellow_base: string;
  blue_team: string[];
  yellow_team: string[];
  rangers: string[];
  split_teams: boolean;
  tactical_map: boolean;
  global_map: boolean;
  tournament_active: boolean;
  recruitment_open: boolean;
}

const bases: { key: BaseKey; label: string }[] = [
  { key: "blue_base", label: "Base Azul (A)" },
  { key: "yellow_base", label: "Base Amarela (B)" },
];

const lists: { key: TeamKey; label: string; wide?: boolean }[] = [
  { key: "blue_team", label: "Time Azul (Base A)" },
  { key: "yellow_team", label: "Time Amarelo (Base B)" },
  { key: "rangers", label: "Rangers / fiscais do jogo", wide: true },
];

const features: { key: FeatureKey; label: string; description: string }[] = [
  { key: "tactical_map", label: "Mapa tático", description: "Mapa P2P com a posição da equipe durante o jogo." },
  { key: "global_map", label: "Mapa global", description: "Mostra no mapa também operadores de outras equipes." },
  { key: "tournament_active", label: "Torneio ativo", description: "Libera inscrições e telas do torneio em andamento." },
  { key: "recruitment_open", label: "Recrutamento aberto", description: "Permite novos cadastros de recrutas." },
];

const settingsStore = useSettingsStore();
const toast = useToast();
const { getCurrentLocation, isLoading: isGpsLoading } = useGps();

const loading = ref(true);
const saving = ref(false);
const settingsData = ref<ISetting>({} as ISetting);
const operatorsList = ref<IOperator[]>([]);

const emptyForm = (): SettingsForm => ({
  team_name: "",
  monthly_fee: 0,
  max_pending_payments: 3,
  registration_start_date: "",
  blue_base: "",
  yellow_base: "",
  blue_team: [],
  yellow_team: [],
  rangers: [],
  split_teams: false,
  tactical_map: false,
  global_map: false,
  tournament_active: false,
  recruitment_open: false,
});

const toForm = (data: ISetting): SettingsForm => ({
  ...emptyForm(),
  team_name: data.team_name ?? "",
  monthly_fee: data.monthly_fee ?? 0,
  max_pending_payments: data.max_pending_payments ?? 3,
  registration_start_date: data.registration_start_date ?? "",
  blue_base: data.blue_base ?? "",
  yellow_base: data.yellow_base ?? "",
  blue_team: [...(data.blue_team ?? [])],
  yellow_team: [...(data.yellow_team ?? [])],
  rangers: [...(data.rangers ?? [])],
  split_teams: !!data.split_teams,
  tactical_map: !!data.tactical_map,
  global_map: !!data.global_map,
  tournament_active: !!data.tournament_active,
  recruitment_open: !!data.recruitment_open,
});

const form = reactive<SettingsForm>(emptyForm());
const snapshot = ref(JSON.stringify(emptyForm()));
const errors = reactive<Record<string, string>>({});

// o valor salvo é texto dd/mm/aaaa; o DatePicker trabalha com Date
const registrationDate = computed({
  get: () => {
    const date = parseRegistrationDate(form.registration_start_date);
    return date.isValid() ? date.toDate() : null;
  },
  set: (value: Date | null) => {
    form.registration_start_date = value ? dayjs(value).format("DD/MM/YYYY") : "";
  },
});

const dirty = computed(() => JSON.stringify(form) !== snapshot.value);
const updatedAt = computed(() => (settingsData.value?.$updatedAt ? dayjs(settingsData.value.$updatedAt).format("DD/MM/YYYY [às] HH:mm") : ""));

const load = (data: ISetting) => {
  settingsData.value = data;
  Object.assign(form, toForm(data));
  snapshot.value = JSON.stringify(form);
  Object.keys(errors).forEach((key) => delete errors[key]);
};

// um operador só pode estar em uma lista por vez: cada lista oferece quem ainda não foi escalado nas outras
const optionsFor = (key: TeamKey) => {
  const taken = lists.filter((list) => list.key !== key).flatMap((list) => form[list.key]);
  return operatorsList.value.filter((op) => !taken.includes(op.$id));
};

const validate = (): boolean => {
  Object.keys(errors).forEach((key) => delete errors[key]);

  if (form.monthly_fee === null || form.monthly_fee < 0) errors.monthly_fee = "Informe um valor igual ou maior que zero.";
  if (form.max_pending_payments === null || form.max_pending_payments < 0) {
    errors.max_pending_payments = "Informe um número igual ou maior que zero.";
  }
  if (form.registration_start_date && !dayjs(form.registration_start_date, "DD/MM/YYYY", true).isValid()) {
    errors.registration_start_date = "Data inválida. Use dd/mm/aaaa.";
  }

  return Object.keys(errors).length === 0;
};

const discard = () => load(settingsData.value);

const useCurrentPosition = async (key: BaseKey) => {
  try {
    const pos = await getCurrentLocation();
    form[key] = `${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}`;
    toast.add({ severity: "success", summary: "Posição capturada", detail: form[key], life: 3000 });
  } catch (err) {
    toast.add({
      severity: "error",
      summary: "Não foi possível obter a posição",
      detail: (err as Error).message || "Permita o acesso à localização e tente de novo.",
      life: 4000,
    });
  }
};

const save = async () => {
  if (!validate()) {
    toast.add({ severity: "warn", summary: "Revise os campos", detail: "Há valores inválidos na página.", life: 3000 });
    return;
  }

  saving.value = true;
  try {
    const payload: Partial<ISetting> = {
      team_name: form.team_name.trim(),
      monthly_fee: form.monthly_fee ?? 0,
      max_pending_payments: form.max_pending_payments ?? 0,
      registration_start_date: form.registration_start_date,
      blue_base: form.blue_base.trim(),
      yellow_base: form.yellow_base.trim(),
      blue_team: form.blue_team,
      yellow_team: form.yellow_team,
      rangers: form.rangers,
      split_teams: form.split_teams,
      tactical_map: form.tactical_map,
      global_map: form.global_map,
      tournament_active: form.tournament_active,
      recruitment_open: form.recruitment_open,
    };

    const response = await SettingsService.upsert(settingsData.value?.$id, payload);
    load(response);
    await settingsStore.refresh();

    toast.add({ severity: "success", summary: "Sucesso!", detail: "Configurações salvas com sucesso.", life: 3000 });
  } catch (error) {
    console.error("Erro ao salvar configurações:", error);
    toast.add({ severity: "error", summary: "Erro", detail: "Falha ao salvar configurações.", life: 3000 });
  } finally {
    saving.value = false;
  }
};

onMounted(async () => {
  try {
    const [data, ops] = await Promise.all([SettingsService.get(), OperatorService.all()]);
    operatorsList.value = ops;
    load(data);
  } catch (error) {
    console.error("Erro ao carregar configurações:", error);
    toast.add({ severity: "error", summary: "Erro", detail: "Falha ao carregar configurações.", life: 3000 });
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
/* o ícone do campo é um botão: centraliza na altura e fica por cima do texto */
.settings-field__locate {
  top: 50%;
  margin-top: 0;
  right: 0.375rem;
  height: auto;
  transform: translateY(-50%);
  z-index: 1;
}

.settings-field__locate :deep(.p-button-icon) {
  font-size: 1rem;
}

.settings {
  --settings-gap: 1rem;
  display: flex;
  flex-direction: column;
  gap: var(--settings-gap);
  max-width: 64rem;
  margin: 0 auto;
  padding: 1rem;
  padding-bottom: 6rem; /* espaço para a barra de salvar fixa */
}

.settings-header {
  display: flex;
  align-items: center;
  gap: 0.875rem;
}

.settings-header__icon {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 0.75rem;
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
  font-size: 1.4rem;
  flex-shrink: 0;
}

.settings-header__title {
  margin: 0;
  font-size: 1.375rem;
  font-weight: 700;
  color: var(--p-text-color);
}

.settings-header__subtitle {
  margin: 0.125rem 0 0;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.settings-skeleton,
.settings-form {
  display: flex;
  flex-direction: column;
  gap: var(--settings-gap);
}

.settings-card {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.875rem;
  padding: 1.25rem;
}

.settings-card__head {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  margin-bottom: 1rem;
}

.settings-card__head > i {
  font-size: 1.25rem;
  color: var(--p-primary-color);
  margin-top: 0.125rem;
}

.settings-card__title {
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--p-text-color);
}

.settings-card__hint,
.settings-hint {
  margin: 0.125rem 0 0;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

.settings-hint {
  display: block;
  margin-top: 0.25rem;
}

.settings-error {
  color: var(--p-red-700);
  font-size: 0.8125rem;
}

.settings-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.settings-field--wide {
  grid-column: 1 / -1;
}

.settings-toggles {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.settings-toggles .settings-toggle-row {
  padding: 0.75rem 0;
  border-top: 1px solid var(--p-content-border-color);
}

.settings-toggles .settings-toggle-row:first-child {
  border-top: 0;
  padding-top: 0;
}

.settings-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.settings-toggle-row__label {
  font-weight: 600;
  color: var(--p-text-color);
  cursor: pointer;
}

.settings-toggle-row__control {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  flex-shrink: 0;
}

.settings-toggle-row__state {
  min-width: 3.25rem;
  text-align: right;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--p-text-muted-color);
}

.settings-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem 1rem;
  background: var(--p-content-background);
  border-top: 1px solid var(--p-content-border-color);
  box-shadow: 0 -4px 16px rgb(0 0 0 / 8%);
  transform: translateY(110%);
  transition: transform 0.2s ease;
}

.settings-bar--visible {
  transform: translateY(0);
}

.settings-bar__text {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--p-text-color);
}

.settings-bar__actions {
  display: flex;
  gap: 0.5rem;
}

@media (max-width: 640px) {
  .settings-fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .settings-bar {
    flex-direction: column;
    align-items: stretch;
  }

  .settings-bar__actions > * {
    flex: 1;
  }

  .settings-toggle-row__state {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-bar {
    transition: none;
  }
}
</style>
