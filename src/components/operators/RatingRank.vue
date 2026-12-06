<template>
  <div class="inline-flex items-center gap-2 flex-wrap justify-center" role="img" :aria-label="description">
    <span class="inline-flex gap-0.5 text-[1.125rem] leading-none" aria-hidden="true">
      <i v-for="n in 5" :key="n" :class="n <= stars ? 'ri-star-fill rating-rank__on' : 'ri-star-line rating-rank__off'"></i>
    </span>
    <span class="text-[0.875rem] font-bold text-color" aria-hidden="true">{{ label }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { getRatingRank } from "@/constants/airsoft";

const props = defineProps<{ rating?: number | null }>();

/** Estrelas de 0 a 5; sem estrelas (0 ou vazio) é Novato. */
const stars = computed(() => Math.max(0, Math.min(5, Math.round(props.rating ?? 0))));
const label = computed(() => getRatingRank(stars.value) ?? "");
const description = computed(() => (stars.value === 0 ? `${label.value}: sem estrelas` : `${stars.value} ${stars.value === 1 ? "estrela" : "estrelas"}: ${label.value}`));
</script>

<style scoped>
/* 3,07:1 sobre branco: passa o mínimo de 3:1 para ícones */
.rating-rank__on {
  color: var(--p-yellow-600);
}

.rating-rank__off {
  color: var(--p-surface-400);
}
</style>
