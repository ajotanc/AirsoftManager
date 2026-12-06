<template>
  <div class="p-6">
    <div class="border-b border-black/20 pb-6 mb-6">
      <div class="flex flex-wrap">
        <div class="flex-none p-2 w-full">
          <Skeleton width="60%" height="3rem" class="mb-2" />
        </div>
        <div class="flex-none p-2 w-full">
          <div class="flex justify-between items-center">
            <Skeleton width="80px" height="1.5rem" border-radius="2rem" />
            <div class="flex flex-col items-end">
              <Skeleton width="40px" height="2.5rem" class="mb-1" />
              <Skeleton width="60px" height="0.8rem" />
            </div>
          </div>
        </div>
        <div class="flex-none p-2 w-full">
          <div class="flex gap-4">
            <Skeleton width="200px" height="1.2rem" />
            <Skeleton width="150px" height="1.2rem" />
          </div>
        </div>
        <div class="flex-none p-2 w-full">
          <div class="flex gap-4">
            <Skeleton width="180px" height="3rem" />
            <Skeleton width="180px" height="3rem" />
            <Skeleton width="3rem" height="3rem" />
            <Skeleton width="3rem" height="3rem" />
          </div>
        </div>
      </div>
    </div>

    <div class="flex flex-wrap">
      <div class="flex-none p-2 w-full md:w-2/3">
        <div class="bg-exd-bg p-6 rounded-border border border-black/10 mb-6">
          <Skeleton width="100%" height="300px" class="mb-6" />
          <Skeleton width="40%" height="2rem" class="mb-4" />
          <div class="flex flex-col gap-2">
            <Skeleton width="100%" height="1rem" />
            <Skeleton width="95%" height="1rem" />
            <Skeleton width="98%" height="1rem" />
            <Skeleton width="40%" height="1rem" />
          </div>
        </div>

        <div class="bg-exd-bg p-6 rounded-border border border-white/10">
          <Skeleton width="30%" height="1.5rem" class="mb-4" />
          <div class="py-2 rounded-border flex justify-between">
            <Skeleton width="60%" height="1.2rem" />
            <Skeleton width="100px" height="1.2rem" />
          </div>
          <Skeleton width="100%" height="300px" class="mt-4 rounded-border" />
        </div>
      </div>

      <div class="flex-none p-2 w-full md:w-1/3">
        <div class="bg-exd-bg p-6 rounded-border border border-white/10 mb-6">
          <Skeleton width="50%" height="1.2rem" class="mb-6" />
          <div class="flex flex-col gap-2 mb-6">
            <Skeleton width="100%" height="3rem" />
            <Skeleton width="100%" height="3rem" />
          </div>
          <div class="flex gap-2 mb-4 border-b border-white/10 pb-2">
            <Skeleton width="80px" height="2rem" />
            <Skeleton width="80px" height="2rem" />
          </div>
          <div v-for="n in 5" :key="n" class="flex items-center gap-4 mb-4">
            <Skeleton shape="circle" size="2rem" />
            <Skeleton width="60%" height="1rem" />
          </div>
        </div>

        <div class="bg-exd-bg p-6 rounded-border border border-white/10">
          <Skeleton width="100%" height="10rem" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Skeleton } from 'primevue';
</script>