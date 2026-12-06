<template>
  <div class="flex items-center justify-between text-[12px] font-semibold">
    <span>{{ op.codename || op.name }}</span>
    <div class="flex items-center gap-1">
      <Button :label="stat?.kills?.toString() ?? '0'" class="button-icon w-6! h-6!" severity="secondary" outlined
        readonly />
      <Button :label="stat?.deaths?.toString() ?? '0'" class="button-icon w-6! h-6!" severity="danger" outlined
        readonly />
      <template v-if="canEdit">
        <Button aria-label="Registrar abate" class="button-icon w-6! h-6!" icon="ri-crosshair-2-line" :disabled="disabled"
          @click="emit('kill', op)" />
        <Button aria-label="Registrar morte" class="button-icon w-6! h-6!" icon="ri-skull-line" :disabled="disabled" severity="danger"
          @click="emit('death', op)" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { IOperator } from '@/services/operator'
import type { IRanking } from '@/services/ranking'

defineProps<{
  op: IOperator
  stat: IRanking | undefined
  canEdit: boolean
  disabled: boolean
}>()

const emit = defineEmits<{
  (e: 'kill', op: IOperator): void
  (e: 'death', op: IOperator): void
}>()
</script>
