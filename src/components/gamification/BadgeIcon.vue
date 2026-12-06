<template>
    <div class="badge-icon-container" :class="{ 'is-grouped': group }" tabindex="0"
        v-tooltip.top.focus="badgeInfo.label" :style="{
            width: size === 'large' ? '50px' : size === 'small' ? '38px' : '48px',
            height: size === 'large' ? '50px' : size === 'small' ? '38px' : '48px',
        }">
        <div v-if="badgeInfo.label" class="p-0.75 w-full h-full rounded-[50%] bg-(--surface-card,#ffffff) flex items-center justify-center">
            <div class="flex items-center justify-center w-full h-full rounded-[50%] border overflow-hidden" :style="{
                backgroundColor: earned ? badgeInfo.color + '40' : '#f1f5f9',
                borderColor: earned ? badgeInfo.color : '#e2e8f0',
            }">
                <i :class="[earned ? badgeInfo.icon : 'ri-lock-line', size === 'large' ? 'text-2xl' : size === 'small' ? 'text-base' : 'text-xl']"
                    :style="{ color: earned ? badgeInfo.color : '#94a3b8' }"></i>
            </div>
        </div>
        <div v-if="!badgeInfo.label && counter" class="cursor-pointer p-0.75 w-full h-full rounded-[50%] bg-(--surface-card,#ffffff) flex items-center justify-center" role="button" tabindex="0" aria-label="Ver todas as insígnias" @click="$router.push('/game/badges')" @keydown.enter.prevent="$router.push('/game/badges')" @keydown.space.prevent="$router.push('/game/badges')">
            <div class="flex items-center justify-center w-full h-full rounded-[50%] border overflow-hidden" :style="{
                backgroundColor: 'var(--p-gray-300)',
                borderColor: 'var(--p-gray-400)',
            }">
                <span class="text-sm font-bold" :style="{ color: 'var(--p-gray-700)' }">+{{ counter
                    }}</span>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { BadgeService } from '@/services/badge';

const props = defineProps<{
    slug?: string;
    earned?: boolean;
    group?: boolean;
    counter?: number;
    size?: 'small' | 'normal' | 'large';
}>();

const badgeInfo = computed(() => BadgeService.getBadgeDefinition(props.slug));
</script>

<style scoped>
.badge-container {
    display: inline-flex;
    position: relative;
    transition: transform 0.2s ease;
}

.is-grouped {
    margin-left: -16px;
}

.is-grouped:first-child {
    margin-left: 0;
}

.is-grouped:hover {
    transform: translateY(-4px);
    z-index: 10 !important;
}

.badge-container:focus {
    outline: none;
}
</style>
