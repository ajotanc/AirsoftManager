<template>
  <div class="p-4">
    <!-- 1. Painel Administrativo Skeleton -->
    <div class="mb-6 flex flex-col gap-4">
      <Skeleton width="180px" height="1.5rem" class="mb-4" />
      <div class="flex flex-wrap">
        <div class="flex-none p-2 w-full md:w-1/2">
          <Skeleton height="100px" borderRadius="12px" />
        </div>
        <div class="flex-none p-2 w-full md:w-1/2">
          <Skeleton height="100px" borderRadius="12px" />
        </div>
      </div>
    </div>

    <!-- 2. Info Skeleton -->
    <div class="mb-6 flex flex-col gap-4">
      <div class="section-title text-[11px] font-bold tracking-[.15em] uppercase text-(--p-blue-300) flex items-center gap-2">
        <Skeleton width="200px" height="1.5rem" />
      </div>
      <div class="flex flex-wrap bg-(--p-blue-100) border border-(--p-blue-100) rounded-lg overflow-hidden">
        <div v-for="i in 6" :key="'info-' + i" class="flex-none p-2 w-full md:w-1/3 lg:w-1/6">
          <div class="info-card py-4 px-5 bg-exd-bg relative overflow-hidden flex flex-col gap-1 isolate">
            <Skeleton width="50px" height="0.7rem" class="mb-2" />
            <Skeleton width="100%" height="1.2rem" />
          </div>
        </div>
      </div>
    </div>

    <!-- 3. Bracket Skeleton (CORRIGIDO) -->
    <div class="mb-6 flex flex-col gap-4">
      <div class="section-title text-[11px] font-bold tracking-[.15em] uppercase text-(--p-blue-300) flex items-center gap-2">
        <Skeleton width="150px" height="1.5rem" />
      </div>
      <div class="bg-(--p-blue-100) border border-(--p-blue-100) rounded-lg overflow-hidden">
        <div class="info-card red py-4 px-5 bg-exd-bg relative overflow-hidden flex flex-col gap-1 isolate">
          <div class="bracket-wrapper overflow-hidden!">
            <div class="flex gap-8 items-start pt-4 w-full">
              <!-- Round 1: 4 partidas -->
              <div class="shrink-0">
                <div class="round-label">
                  <Skeleton width="60px" height="16px" />
                </div>
                <div v-for="m in 4" :key="'r1-' + m" class="match-card shadow-3 w-55 bg-(--p-blue-50) border border-(--p-blue-100) rounded-lg overflow-hidden mt-5!">
                  <div class="p-2 border-b border-exd-border">
                    <Skeleton width="80px" height="20px" />
                  </div>
                  <div class="p-2">
                    <Skeleton width="80px" height="20px" />
                  </div>
                </div>
              </div>
              <!-- Round 2: 2 partidas -->
              <div class="hidden md:block shrink-0">
                <div class="round-label">
                  <Skeleton width="60px" height="16px" />
                </div>
                <div v-for="m in 2" :key="'r2-' + m" class="match-card shadow-3 w-55 bg-(--p-blue-50) border border-(--p-blue-100) rounded-lg overflow-hidden mt-16.75!"
                  :class="{ 'mt-28.5!': m === 2 }">
                  <div class="p-2 border-b border-exd-border">
                    <Skeleton width="80px" height="20px" />
                  </div>
                  <div class="p-2 border-b border-exd-border">
                    <Skeleton width="80px" height="20px" />
                  </div>
                </div>
              </div>
              <!-- Round 3: 1 partida -->
              <div class="hidden lg:block shrink-0">
                <div class="round-label">
                  <Skeleton width="60px" height="16px" />
                </div>
                <div v-for="m in 1" :key="'r3-' + m" class="match-card shadow-3 w-55 bg-(--p-blue-50) border border-(--p-blue-100) rounded-lg overflow-hidden mt-40.5!">
                  <div class="p-2 border-b border-exd-border">
                    <Skeleton width="80px" height="20px" />
                  </div>
                  <div class="p-2">
                    <Skeleton width="80px" height="20px" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 1. Skeleton dos Cards de Destaque (MVP) -->
    <div class="flex flex-col gap-4 mb-4">
      <div class="section-title text-[11px] font-bold tracking-[.15em] uppercase text-(--p-blue-300) flex items-center gap-2">
        <Skeleton width="120px" height="1.5rem" />
      </div>
      <div class="flex flex-wrap bg-(--p-blue-100) border border-(--p-blue-100) rounded-lg overflow-hidden">
        <!-- 3 Cards (Pontos, Kills, Headshots) -->
        <div v-for="i in 3" :key="'mvp-' + i" class="flex-none p-2 w-full md:w-1/3">
          <div class="info-card py-4 px-5 bg-exd-bg relative overflow-hidden flex flex-col gap-1 isolate">
            <!-- Simula o BG (PTS, KLS, HS) -->
            <Skeleton width="40px" height="0.7rem" class="mb-4" />
            <!-- Simula Label (Estrela, Alvo, Caveira) -->
            <Skeleton width="60%" height="0.9rem" class="mb-4" />
            <!-- Simula Nome do Operador -->
            <Skeleton width="80%" height="1.4rem" class="mb-2" />
            <!-- Simula Nome do Time -->
            <Skeleton width="40%" height="0.7rem" class="mb-4" />
            <!-- Simula Valor Grande -->
            <Skeleton width="100px" height="2rem" />
          </div>
        </div>
      </div>
    </div>

    <!-- 2. Skeleton do Leaderboard Geral -->
    <div class="flex flex-col gap-4 mb-4">
      <div class="section-title text-[11px] font-bold tracking-[.15em] uppercase text-(--p-blue-300) flex items-center gap-2">
        <Skeleton width="180px" height="1.5rem" />
      </div>
      <div class="bg-exd-bg border border-(--p-blue-100) rounded-lg overflow-x-auto">
        <!-- Header da Tabela -->
        <div class="lb-header bg-(--p-blue-50) border-b border-b-(--p-blue-100) font-bold uppercase">
          <div class="lb-cell center w-10!">
            <Skeleton width="15px" />
          </div>
          <div class="lb-cell flex-2!">
            <Skeleton width="80px" />
          </div>
          <!-- 10 colunas de stats -->
          <div v-for="h in 10" :key="'h-' + h" class="lb-cell center">
            <Skeleton width="20px" />
          </div>
        </div>

        <!-- 5 Linhas de Exemplo -->
        <div v-for="row in 5" :key="'row-' + row" class="lb-row">
          <div class="lb-cell center rank">
            <Skeleton shape="circle" size="1.8rem" />
          </div>
          <div class="lb-cell flex-2!">
            <Skeleton width="120px" height="1rem" class="mb-1" />
            <Skeleton width="60px" height="0.6rem" />
          </div>
          <!-- Stats Cells -->
          <div v-for="s in 10" :key="'s-' + s" class="lb-cell center">
            <Skeleton width="25px" height="0.9rem" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import Skeleton from "primevue/skeleton";
import "@/components/tournament/style.css";

</script>

<style scoped></style>
