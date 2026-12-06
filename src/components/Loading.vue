<template>
  <div v-if="loading" class="fixed top-0 left-0 w-full h-full bg-(--px-mask-background,var(--p-mask-background)) flex items-center justify-center z-1">
    <div :class="['loading', { 'w-12 h-12': !label }]">
      <i class="text-2xl ri-loader-2-line animate-spin"></i>
      <span v-if="label">{{ label }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  label?: string
  loading: boolean
}>()
</script>

<style scoped>
.loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--p-button-gap);
  font-weight: bold;
  background-color: var(--p-blue-500);
  color: var(--p-surface-0);
  border-radius: var(--p-button-border-radius);
  padding: var(--p-button-sm-padding-y) var(--p-button-sm-padding-x);
}
</style>
