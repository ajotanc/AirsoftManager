<script setup lang="ts">
import Slider from 'primevue/slider'
import { ref, watch } from 'vue'
import { hexToHsv, hsvToHex } from '@/functions/color'

// Área de saturação/brilho e faixa de matiz que ocupam toda a largura disponível
// (o ColorPicker inline do PrimeVue tem tamanho fixo). Adaptado do projeto Patrimo.
const props = defineProps<{ hex: string }>()
const emit = defineEmits<{ 'update:hex': [value: string] }>()

const h = ref(0)
const s = ref(0)
const v = ref(0)

// Segue o hex de fora; o matiz é mantido quando a cor é cinza ou preta (o hex não guarda o matiz)
watch(
  () => props.hex,
  (hex) => {
    if (hsvToHex(h.value, s.value, v.value) === hex) return
    const n = hexToHsv(hex)
    s.value = n.s
    v.value = n.v
    if (n.s > 0 && n.v > 0) h.value = n.h
  },
  { immediate: true }
)

const apply = () => emit('update:hex', hsvToHex(h.value, s.value, v.value))
const clamp = (n: number) => Math.min(1, Math.max(0, n))

const area = ref<HTMLElement | null>(null)
let dragging = false
function move(e: PointerEvent) {
  const r = area.value?.getBoundingClientRect()
  if (!r) return
  s.value = clamp((e.clientX - r.left) / r.width)
  v.value = 1 - clamp((e.clientY - r.top) / r.height)
  apply()
}
function down(e: PointerEvent) {
  dragging = true
  area.value?.setPointerCapture(e.pointerId)
  move(e)
}
const up = () => {
  dragging = false
}

/** Setas movem o ponto (Shift = passo maior), para quem não usa o mouse. */
function key(e: KeyboardEvent) {
  const step = e.shiftKey ? 0.1 : 0.01
  const d: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, step],
    ArrowDown: [0, -step]
  }
  const m = d[e.key]
  if (!m) return
  e.preventDefault()
  s.value = clamp(s.value + m[0])
  v.value = clamp(v.value + m[1])
  apply()
}

function setHue(value: number | number[]) {
  h.value = Array.isArray(value) ? value[0]! : value
  apply()
}
</script>

<template>
  <div class="flex flex-column w-full gap-3">
    <div
      ref="area"
      role="slider"
      tabindex="0"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round(s * 100)"
      :aria-valuetext="`${Math.round(s * 100)}% / ${Math.round(v * 100)}%`"
      class="color-area relative w-full border-round"
      aria-label="Saturação e brilho"
      :style="{
        backgroundColor: `hsl(${h} 100% 50%)`,
        backgroundImage: 'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)'
      }"
      @pointerdown="down"
      @pointermove="dragging && move($event)"
      @pointerup="up"
      @pointercancel="up"
      @keydown="key"
    >
      <span class="color-cursor absolute border-circle shadow-2" :style="{ left: `${s * 100}%`, top: `${(1 - v) * 100}%` }" />
    </div>
    <Slider :model-value="h" :min="0" :max="360" class="hue-slider" aria-label="Matiz" @update:model-value="setHue" />
  </div>
</template>

<style scoped>
.color-area {
  height: 9rem;
  cursor: crosshair;
  touch-action: none;
}

.color-cursor {
  width: 1rem;
  height: 1rem;
  transform: translate(-50%, -50%);
  border: 2px solid #fff;
  pointer-events: none;
}

.hue-slider {
  background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
}

.hue-slider :deep(.p-slider-range) {
  background: transparent;
}
</style>
