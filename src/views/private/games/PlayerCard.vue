<template>
  <div class="flex items-center justify-center py-4">
    <StatsCard :operator="operator" buttons />
  </div>
</template>

<script setup lang="ts">
import StatsCard from '@/components/gamification/StatsCard.vue';
import { useOperator } from '@/composables/useOperator';

const { operator } = useOperator();
</script>