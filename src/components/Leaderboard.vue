<template>
  <div class="flex flex-wrap bg-(--p-blue-100) border border-(--p-blue-100) rounded-lg overflow-hidden mb-4">
    <div v-if="mvpPoints" class="info-card flex-none p-2 w-full md:w-1/3 gold py-4 px-5 bg-exd-bg relative overflow-hidden flex flex-col gap-1 isolate">
      <div class="absolute top-0 right-1 text-[48px] font-black opacity-4 leading-none pointer-events-none tracking-[-.02em] text-(--p-yellow-500) z-[-1]">PTS</div>
      <div class="text-[10px] font-bold tracking-[.12em] uppercase text-(--p-yellow-700) mb-0.5"><i class="ri-star-fill mr-1" aria-hidden="true"></i>Maior Pontuação</div>
      <div class="text-[17px] font-bold text-(--p-blue-700) leading-none">{{ mvpPoints.operator.codename || mvpPoints.operator.name }}</div>
      <div class="text-[11px] text-(--p-blue-300)">{{ getTeamName(mvpPoints.operator.$id) }}</div>
      <div class="text-[28px] font-extrabold leading-none mt-2 [font-variant-numeric:tabular-nums] text-(--p-yellow-700)">{{ mvpPoints.points_total ?? 0 }} <span class="text-[12px] font-medium text-(--p-blue-300)">pts</span></div>
    </div>
    <div v-if="mvpKills" class="info-card flex-none p-2 w-full md:w-1/3 red py-4 px-5 bg-exd-bg relative overflow-hidden flex flex-col gap-1 isolate">
      <div class="absolute top-0 right-1 text-[48px] font-black opacity-4 leading-none pointer-events-none tracking-[-.02em] text-(--p-red-500) z-[-1]">KLS</div>
      <div class="text-[10px] font-bold tracking-[.12em] uppercase text-(--p-red-500) mb-0.5"><i class="ri-focus-3-line mr-1" aria-hidden="true"></i>Maior Kills</div>
      <div class="text-[17px] font-bold text-(--p-blue-700) leading-none">{{ mvpKills.operator.codename || mvpKills.operator.name }}</div>
      <div class="text-[11px] text-(--p-blue-300)">{{ getTeamName(mvpKills.operator.$id) }}</div>
      <div class="text-[28px] font-extrabold leading-none mt-2 [font-variant-numeric:tabular-nums] text-(--p-red-500)">{{ mvpKills.kills ?? 0 }} <span class="text-[12px] font-medium text-(--p-blue-300)">kills</span></div>
    </div>
    <div v-if="mvpHeadshots" class="info-card flex-none p-2 w-full md:w-1/3 blue py-4 px-5 bg-exd-bg relative overflow-hidden flex flex-col gap-1 isolate">
      <div class="absolute top-0 right-1 text-[48px] font-black opacity-4 leading-none pointer-events-none tracking-[-.02em] text-(--p-blue-500) z-[-1]">HS</div>
      <div class="text-[10px] font-bold tracking-[.12em] uppercase text-(--p-blue-500) mb-0.5"><i class="ri-skull-line mr-1" aria-hidden="true"></i>Headshots</div>
      <div class="text-[17px] font-bold text-(--p-blue-700) leading-none">{{ mvpHeadshots.operator.codename || mvpHeadshots.operator.name }}</div>
      <div class="text-[11px] text-(--p-blue-300)">{{ getTeamName(mvpHeadshots.operator.$id) }}</div>
      <div class="text-[28px] font-extrabold leading-none mt-2 [font-variant-numeric:tabular-nums] text-(--p-blue-500)">{{ mvpHeadshots.head_hits ?? 0 }} <span class="text-[12px] font-medium text-(--p-blue-300)">hs</span></div>
    </div>
  </div>
  <div class="bg-exd-bg border border-(--p-blue-100) rounded-lg overflow-x-auto">
    <div class="lb-header bg-(--p-blue-50) border-b border-b-(--p-blue-100) font-bold uppercase">
      <div class="lb-cell center">#</div>
      <div class="lb-cell">Operador</div>
      <div class="lb-cell center">K</div>
      <div class="lb-cell center">D</div>
      <div class="lb-cell center">K/D</div>
      <div class="lb-cell center">HS</div>
      <div class="lb-cell center">Torso</div>
      <div class="lb-cell center">MMS-E</div>
      <div class="lb-cell center">MMS-D</div>
      <div class="lb-cell center">MMI-E</div>
      <div class="lb-cell center">MMI-D</div>
      <div class="lb-cell center">W</div>
      <div class="lb-cell center">L</div>
      <div class="lb-cell center">Pts</div>
    </div>

    <div v-for="(row, index) in ranked.slice(0, 10)" :key="row.operator.$id" :class="['lb-row', {
      'rank-1': index === 0,
      'rank-2': index === 1,
      'rank-3': index === 2,
    }]">
      <div :class="['lb-cell center rank', { r1: index === 0, r2: index === 1, r3: index === 2 }]">
        <i v-if="index < 3" class="ri-medal-fill text-lg" role="img" :aria-label="`${index + 1}º lugar`"></i>
        <template v-else>{{ index + 1 }}</template>
      </div>
      <div class="lb-cell">
        <div class="text-[13px] font-bold text-(--p-blue-700) leading-[1.2]">{{ row.operator.codename || row.operator.name }}</div>
        <div class="text-[11px] text-(--p-blue-300)">{{ getTeamName(row.operator.$id) }}</div>
      </div>
      <div class="lb-cell center stat">{{ row.kills ?? 0 }}</div>
      <div class="lb-cell center stat deaths">{{ row.deaths ?? 0 }}</div>
      <div class="lb-cell center stat">{{ kd(row) }}</div>
      <div class="lb-cell center stat">{{ hitRate(row.head_hits ?? 0, row.kills ?? 0) }}</div>
      <div class="lb-cell center stat">{{ hitRate(row.torso_hits ?? 0, row.kills ?? 0) }}</div>
      <div class="lb-cell center stat">{{ hitRate(row.mms_left_hits ?? 0, row.kills ?? 0) }}</div>
      <div class="lb-cell center stat">{{ hitRate(row.mms_right_hits ?? 0, row.kills ?? 0) }}</div>
      <div class="lb-cell center stat">{{ hitRate(row.mmi_left_hits ?? 0, row.kills ?? 0) }}</div>
      <div class="lb-cell center stat">{{ hitRate(row.mmi_right_hits ?? 0, row.kills ?? 0) }}</div>
      <div class="lb-cell center stat">{{ row.wins ?? 0 }}</div>
      <div class="lb-cell center stat">{{ row.losses ?? 0 }}</div>
      <div class="lb-cell center stat pts">{{ row.points_total ?? 0 }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ITournamentTeam } from '@/services/tournament'
import type { IRanking } from '@/services/ranking'
import type { IOperator } from '@/services/operator'

interface Props {
  rankings: IRanking[]
  teams: ITournamentTeam[]
}

const props = defineProps<Props>()

const kd = (s: IRanking) => {
  const kills = Number(s.kills) || 0
  const deaths = Number(s.deaths) || 1
  return (kills / deaths).toFixed(2)
}

const ranked = computed(() => {
  const map = new Map<string, IRanking>()

  for (const s of props.rankings) {
    const opId = s.operator.$id
    const existing = map.get(opId)

    if (existing) {
      map.set(opId, {
        ...existing,
        wins: (Number(existing.wins) || 0) + (Number(s.wins) || 0),
        losses: (Number(existing.losses) || 0) + (Number(s.losses) || 0),
        kills: (Number(existing.kills) || 0) + (Number(s.kills) || 0),
        deaths: (Number(existing.deaths) || 0) + (Number(s.deaths) || 0),
        points_total: (Number(existing.points_total) || 0) + (Number(s.points_total) || 0),
        head_hits: (Number(existing.head_hits) || 0) + (Number(s.head_hits) || 0),
        torso_hits: (Number(existing.torso_hits) || 0) + (Number(s.torso_hits) || 0),
        mms_left_hits: (Number(existing.mms_left_hits) || 0) + (Number(s.mms_left_hits) || 0),
        mms_right_hits: (Number(existing.mms_right_hits) || 0) + (Number(s.mms_right_hits) || 0),
        mmi_left_hits: (Number(existing.mmi_left_hits) || 0) + (Number(s.mmi_left_hits) || 0),
        mmi_right_hits: (Number(existing.mmi_right_hits) || 0) + (Number(s.mmi_right_hits) || 0),
      })
    } else {
      map.set(opId, { ...s })
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      // 1. Critério principal: Pontos
      if ((b.points_total ?? 0) !== (a.points_total ?? 0)) {
        return (b.points_total ?? 0) - (a.points_total ?? 0)
      }

      // 2. Primeiro desempate: Mais Kills
      if ((b.kills ?? 0) !== (a.kills ?? 0)) {
        return (b.kills ?? 0) - (a.kills ?? 0)
      }

      // 3. Segundo desempate: Menos Mortes (Invertido, pois menor é melhor)
      return (a.deaths ?? 0) - (b.deaths ?? 0)
    })
})

const mvpPoints = computed(() => ranked.value[0] ?? null)
const mvpKills = computed(() => [...ranked.value].sort((a, b) => (b.kills ?? 0) - (a.kills ?? 0))[0] ?? null)
const mvpHeadshots = computed(() => [...ranked.value].sort((a, b) => (b.head_hits ?? 0) - (a.head_hits ?? 0))[0] ?? null)

function getTeamName(operatorId: string): string {
  const team = props.teams?.find(t => {
    const ops = t.operators as IOperator[];
    return ops.some(op => op.$id === operatorId);
  })

  return team?.name ?? ''
}

const hitRate = (hits: number, kills: number) => {
  if (!kills) return '-'
  return `${Math.round((hits / kills) * 100)}%`
}
</script>
