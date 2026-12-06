<template>
  <div class="flex-none p-2 w-full md:w-1/3">
    <div class="flex flex-col items-center gap-4 py-4 rounded-border bg-exd-bg mb-4">
      <Skeleton shape="circle" size="6rem" />
      <div class="flex flex-col items-center gap-2">
        <Skeleton width="10rem" height="2rem" />
        <Skeleton width="6rem" height="1rem" />
      </div>
      <div class="w-full px-6 mt-2">
        <Skeleton width="100%" height="8px" />
      </div>
      <div class="flex flex-col items-center gap-2 mt-2">
        <Skeleton width="8rem" height="1.5rem" />
        <Skeleton width="12rem" height="1rem" />
      </div>
    </div>

    <div class="card p-4">
      <div class="flex gap-4 mb-6 justify-center">
        <Skeleton width="3rem" height="2rem" />
        <Skeleton width="3rem" height="2rem" />
        <Skeleton width="3rem" height="2rem" />
      </div>

      <div class="flex flex-col items-center gap-4 py-8">
        <Skeleton shape="circle" size="3rem" />
        <Skeleton width="10rem" height="1rem" />
      </div>
    </div>
  </div>
</template>