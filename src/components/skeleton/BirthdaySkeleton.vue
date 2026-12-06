<template>
  <div class="max-w-120 w-full">
    <div class="w-full text-center relative">
      <div class="flex justify-center mb-6">
        <Skeleton shape="circle" size="6rem" />
      </div>
      <div class="flex flex-col items-center gap-2 mb-8">
        <Skeleton width="70%" height="2.5rem" />
        <Skeleton width="40%" height="2.5rem" />
      </div>
      <div class="text-left border-t border-gray-200 pt-6 w-full">
        <div v-for="n in 3" :key="n" class="mb-6 w-full">
          <Skeleton width="100%" height="0.8rem" class="mb-2" />
          <Skeleton width="98%" height="0.8rem" class="mb-2" />
          <Skeleton width="92%" height="0.8rem" class="mb-2" />
          <Skeleton width="35%" height="0.8rem" />
        </div>
        <div class="mt-8">
          <Skeleton width="50%" height="1.8rem" class="mb-4" />
          <Skeleton width="100%" height="1rem" border-radius="2rem" />
        </div>
      </div>
    </div>
  </div>
</template>