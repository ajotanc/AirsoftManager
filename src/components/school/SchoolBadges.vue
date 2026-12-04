<template>
  <div class="flex flex-wrap align-items-center gap-2">
    <Tag icon="ri-time-line" :value="timeText" :severity="timeSeverity" rounded />
    <Tag icon="ri-trophy-line" :value="xpText" :severity="xpSeverity" rounded />
  </div>
</template>

<script setup lang="ts">
import Tag from 'primevue/tag';

withDefaults(defineProps<{
  timeText?: string;
  xpText?: string;
  timeSeverity?: string;
  xpSeverity?: string;
}>(), {
  timeText: 'Leva 3 a 5 min',
  xpText: 'Ganhe +250 XP',
  timeSeverity: 'secondary',
  xpSeverity: 'success'
});
</script>
