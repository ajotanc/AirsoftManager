<template>
  <div class="card relative z-2">
    <Menubar :model="items" class="border-0 border-none border-b border-exd-border rounded-none p-4 bg-exd-bg">
      <template #start>
        <div class="flex items-center gap-2 mr-6 cursor-pointer" @click="router.push('/')">
          <img src="/images/exd.webp" :alt="TEAM_NAME" class="h-16">
        </div>
      </template>

      <template #end>
        <div class="flex flex-col md:flex-row gap-2">
          <Button label="Entrar" outlined @click="router.push('/login')" />
          <Button label="Alistar-se" v-if="checkRegistrationPeriod()" @click="router.push('/register')" />
        </div>
      </template>
    </Menubar>
  </div>
</template>

<script setup lang="ts">
import Menubar from "primevue/menubar";
import Button from "primevue/button";
import { TEAM_NAME } from "@/constants/airsoft";

import router from '@/router';
import { checkRegistrationPeriod } from "@/functions/utils";

const items = [
  { label: "A Equipe", icon: "pi pi-users", command: () => router.push("/") },
  { label: "Contato", icon: "pi pi-envelope" },
];
</script>