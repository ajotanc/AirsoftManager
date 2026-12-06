<script setup lang="ts">
// Adaptado do projeto Patrimo: amostra que abre o seletor (cor, opacidade e código hex).
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Popover from 'primevue/popover'
import Slider from 'primevue/slider'
import { computed, ref, watch } from 'vue'
import { joinColor, splitColor } from '@/functions/color'
import ColorPad from './ColorPad.vue'

/** Cor em `#rrggbb` ou `#rrggbbaa`. */
const model = defineModel<string>({ required: true })
defineProps<{ label: string; appendTo?: HTMLElement | string }>()

const popover = ref<InstanceType<typeof Popover> | null>(null)
const current = computed(() => splitColor(model.value))
const percent = computed(() => Math.round(current.value.alpha * 100))

// campo hex: edita um rascunho e só aplica ao confirmar (Enter ou sair do campo)
const draft = ref(model.value)
watch(model, (value) => { draft.value = value })
const HEX = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i
function commitHex() {
  const match = HEX.exec(draft.value.trim())
  if (!match) { draft.value = model.value; return }
  const alpha = match[2] ? Number.parseInt(match[2], 16) / 255 : current.value.alpha
  model.value = joinColor(`#${match[1]!.toLowerCase()}`, alpha)
}

const setHex = (hex: string) => { model.value = joinColor(hex, current.value.alpha) }
const setOpacity = (value: number | number[]) => { model.value = joinColor(current.value.hex, (Array.isArray(value) ? value[0]! : value) / 100) }

// conta-gotas nativo do Chromium; sem ele o botão não aparece
type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> }
const EyeDropper = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper
async function pickFromScreen() {
  if (!EyeDropper) return
  try {
    const { sRGBHex } = await new EyeDropper().open()
    setHex(sRGBHex.toLowerCase())
  } catch {
    // Esc fecha o conta-gotas sem escolher: nada a fazer
  }
}
</script>

<template>
  <div class="flex items-center gap-4">
    <Button severity="secondary" outlined :aria-label="label" aria-haspopup="dialog" @click="popover?.toggle($event)">
      <span class="rounded-border block w-6 h-6" :style="{ backgroundColor: model }" />
    </Button>
    <span class="flex-1">{{ label }}</span>
    <span class="text-sm text-exd-muted">{{ model }}</span>

    <Popover ref="popover" :appendTo="appendTo" class="w-72">
      <div class="flex flex-col w-full gap-4">
        <ColorPad :hex="current.hex" @update:hex="setHex" />
        <div class="flex items-center gap-4">
          <Slider :model-value="percent" :min="0" :max="100" class="flex-1" aria-label="Opacidade" @update:model-value="setOpacity" />
          <span class="text-sm w-12 text-right">{{ percent }}%</span>
        </div>
        <div class="flex items-center gap-2">
          <InputText v-model="draft" class="flex-1 min-w-0" autocomplete="off" aria-label="Código da cor" @keydown.enter.prevent="commitHex" @blur="commitHex" />
          <Button v-if="EyeDropper" v-tooltip.top="'Conta-gotas'" icon="ri-sip-line" severity="secondary" aria-label="Conta-gotas" @click="pickFromScreen" />
        </div>
      </div>
    </Popover>
  </div>
</template>
