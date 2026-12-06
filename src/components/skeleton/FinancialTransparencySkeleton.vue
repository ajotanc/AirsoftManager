<template>
  <div class="flex flex-wrap">
    <div v-for="i in 4" :key="i" class="flex-none p-2 w-full md:w-1/4">
      <div class="card shadow-3 p-4 rounded-border bg-white h-32">
        <Skeleton width="50%" class="mb-2" />
        <Skeleton width="80%" height="2rem" />
      </div>
    </div>
    <div class="flex-none p-2 w-full lg:w-2/3">
      <Skeleton height="350px" class="rounded-border" />
    </div>
    <div class="flex-none p-2 w-full lg:w-1/3">
      <Skeleton height="350px" class="rounded-border" />
    </div>
    <div class="flex-none p-2 w-full">
      <Skeleton height="350px" class="rounded-border" />
    </div>
  </div>
</template>