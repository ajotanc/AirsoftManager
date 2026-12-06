<template>
  <section class="range" aria-labelledby="range-title">
    <div>
      <h2 class="m-0 text-[clamp(4rem,9vw,9rem)] leading-[0.9] max-[52.01rem]:text-[min(13vw,7svh)]" id="range-title">Estande de tiro</h2>
      <p class="mx-0 max-w-lg mt-5 mb-8 text-[1.25rem] leading-[1.6] max-[52.01rem]:mx-0 max-[52.01rem]:mt-3 max-[52.01rem]:mb-6 max-[52.01rem]:text-[1rem] max-[52.01rem]:leading-[1.45]">{{ ROUND_SECONDS }} segundos de pista quente. Derrube os alvos, poupe os aliados e prove sua patente.</p>
      <Button label="Entrar no estande" severity="warn" size="large" @click="open" />
      <p v-if="best" class="mx-0 max-w-lg mt-4 mb-0 text-[1.25rem] leading-[1.6] text-(--p-yellow-500) max-[52.01rem]:mx-0 max-[52.01rem]:mt-2 max-[52.01rem]:mb-0 max-[52.01rem]:text-[1rem] max-[52.01rem]:leading-[1.45]">Seu recorde: <b>{{ best }} pontos</b></p>
    </div>

    <div class="briefing">
      <h3 class="mx-0 mt-0 mb-4 text-(--p-yellow-500) text-[1.75rem] max-[52.01rem]:mb-2 max-[52.01rem]:text-[1.25rem]">Regras de engajamento</h3>
      <ul class="mx-0 p-0 mt-0 mb-8 [list-style:none] max-[52.01rem]:mb-5">
        <li class="py-[1.1rem] px-0 grid grid-cols-[3.75rem_1fr] items-center gap-4 leading-normal max-[52.01rem]:leading-[1.35]"><span class="face mini justify-self-center" aria-hidden="true"></span><span>Alvo vermelho: pontua, e cada 5 seguidos sobem o combo até x4.</span></li>
        <li class="py-[1.1rem] px-0 grid grid-cols-[3.75rem_1fr] items-center gap-4 leading-normal max-[52.01rem]:leading-[1.35]"><span class="face mini friendly justify-self-center" aria-hidden="true"><img class="w-[92%] h-[92%] object-contain pointer-events-none" src="/images/exd.webp" alt="" /></span><span>Aliado: perde {{ ALLY_PENALTY }} pontos e o combo.</span></li>
        <li class="py-[1.1rem] px-0 grid grid-cols-[3.75rem_1fr] items-center gap-4 leading-normal max-[52.01rem]:leading-[1.35]"><span class="face mini empty justify-self-center" aria-hidden="true"><i class="ri-focus-3-line"></i></span><span>Tiro fora ou alvo que escapa zera o combo.</span></li>
      </ul>
      <h3 class="mx-0 mt-0 mb-4 text-(--p-yellow-500) text-[1.75rem] max-[52.01rem]:mb-2 max-[52.01rem]:text-[1.25rem]">Patentes</h3>
      <dl class="m-0 max-[52.01rem]:flex max-[52.01rem]:justify-between max-[52.01rem]:gap-2">
        <div class="py-2 px-0 flex justify-between gap-4 [border-top:1px_dashed_color-mix(in_srgb,var(--p-yellow-500)_45%,transparent)] max-[52.01rem]:flex-col max-[52.01rem]:gap-0" v-for="rank in [...RANKS].reverse()" :key="rank.title">
          <dt class="text-[1.25rem] max-[52.01rem]:text-[1rem]">{{ rank.title }}</dt>
          <dd class="m-0">{{ rank.min }}+ pontos</dd>
        </div>
      </dl>
    </div>

    <Dialog v-model:visible="visible" modal block-scroll :show-header="false" aria-label="Estande de tiro"
      class="w-screen! h-dvh! max-h-dvh! m-0! border-0! rounded-none!"
      :content-style="{ height: '100%', padding: 0, background: 'var(--p-surface-950)', color: 'var(--p-surface-0)' }"
      @hide="stop">
      <div class="game [--target:min(4.25rem,9svh)]">
        <div class="hud px-3 flex items-center gap-[clamp(0.75rem,4vw,3rem)] pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-[clamp(1rem,4vw,1.5rem)]">
          <span class="flex flex-col leading-none">Pontos <b class="text-[1.6em] [font-variant-numeric:tabular-nums]">{{ score }}</b></span>
          <span class="flex flex-col leading-none" :class="{ hot: multiplier > 1 }">Combo <b class="text-[1.6em] [font-variant-numeric:tabular-nums]">x{{ multiplier }}</b></span>
          <span class="flex flex-col leading-none">Tempo <b class="text-[1.6em] [font-variant-numeric:tabular-nums]">{{ left }}s</b></span>
          <div class="controls flex ml-auto">
            <Button :icon="muted ? 'ri-volume-mute-line' : 'ri-volume-up-line'" text rounded severity="secondary"
              :aria-label="muted ? 'Ligar o som' : 'Desligar o som'" :aria-pressed="muted" @click="muted = !muted" />
            <Button icon="ri-close-line" text rounded severity="secondary" aria-label="Sair do estande"
              @click="visible = false" />
          </div>
        </div>
        <div class="h-2 bg-(--p-surface-800)" aria-hidden="true">
          <span class="block h-full bg-(--p-yellow-500) origin-[left] [transition:transform_1s_linear]" :style="{ transform: `scaleX(${left / ROUND_SECONDS})` }"></span>
        </div>

        <div class="arena" :class="{ shake }" @pointerdown="miss" @animationend.self="shake = false">
          <p v-if="phase === 'countdown'" class="count m-0 grid place-items-center h-full text-(--p-yellow-500) text-[min(50vw,45dvh)]" role="status">
            <span :key="count">{{ count }}</span>
          </p>

          <Button v-else-if="phase === 'running' && target" unstyled class="target"
            :class="{ ally: target.ally }" :aria-label="target.ally ? 'Aliado: não atire' : 'Alvo: atirar'"
            :style="{ left: target.x, top: target.y }" @pointerdown.stop="shoot" @click="keyShoot">
            <span :key="target.id" class="face">
              <img class="w-[92%] h-[92%] object-contain pointer-events-none" v-if="target.ally" src="/images/exd.webp" alt="" draggable="false" />
            </span>
          </Button>

          <div v-else-if="phase === 'over'" class="p-4 flex flex-col items-center justify-center gap-4 h-full text-center cursor-default" role="status" @pointerdown.stop>
            <p class="rank m-0 text-(--p-yellow-500) text-[clamp(3rem,12vw,7rem)] leading-[0.9]">{{ rankFor(score) }}</p>
            <p class="total m-0 text-[2.5rem]">{{ score }} pontos</p>
            <p class="m-0">{{ hits }} acertos · melhor sequência {{ bestStreak }}{{ record ? ' · novo recorde!' : '' }}</p>
            <Button label="Jogar de novo" severity="warn" size="large" @click="start" />
            <slot />
          </div>

          <span v-for="mark in marks" :key="mark.id" class="mark" :class="mark.tone" aria-hidden="true"
            :style="{ left: mark.x, top: mark.y }" @animationend="marks.shift()">{{ mark.text }}</span>
        </div>
      </div>
    </Dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import { ALLY_PENALTY, RANKS, ROUND_SECONDS, multiplierFor, rankFor } from "./range";

const BEST_KEY = "exd-range-best";

const visible = ref(false);
const phase = ref<"countdown" | "running" | "over">("countdown");
const count = ref(3);
const score = ref(0);
const hits = ref(0);
const streak = ref(0);
const bestStreak = ref(0);
const left = ref(ROUND_SECONDS);
const best = ref(Number(localStorage.getItem(BEST_KEY)) || 0);
const record = ref(false);
const muted = ref(false);
const shake = ref(false);
const target = ref<{ id: number; x: string; y: string; ally: boolean }>();
const marks = ref<{ id: number; x: string; y: string; text: string; tone: string }[]>([]);
const multiplier = computed(() => multiplierFor(streak.value));

let timers: number[] = [];
let hop: number | undefined;
let nextId = 0;
let audio: AudioContext | undefined;

const stop = () => {
  timers.forEach(clearTimeout);
  timers = [];
  clearTimeout(hop);
};

// sons sintetizados: nenhum arquivo para baixar
const beep = (frequency: number, duration = 0.08, type: OscillatorType = "square") => {
  if (muted.value || !audio) return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.08, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + duration);
};

const between = () => `${14 + Math.random() * 72}%`;

// cada alvo some sozinho; o tempo encurta conforme os acertos
const spawn = () => {
  const ally = Math.random() < 0.2;
  target.value = { id: nextId++, x: between(), y: between(), ally };
  clearTimeout(hop);
  hop = window.setTimeout(() => {
    if (!ally) streak.value = 0;
    spawn();
  }, Math.max(700, 1500 - hits.value * 30));
};

const finish = () => {
  stop();
  phase.value = "over";
  record.value = score.value > best.value;
  if (record.value) {
    best.value = score.value;
    localStorage.setItem(BEST_KEY, `${score.value}`);
  }
  beep(330, 0.5, "triangle");
};

const tick = () => {
  if (--left.value <= 0) return finish();
  timers.push(window.setTimeout(tick, 1000));
};

const countdown = () => {
  beep(440);
  timers.push(window.setTimeout(() => {
    if (--count.value > 0) return countdown();
    phase.value = "running";
    beep(880, 0.2);
    spawn();
    timers.push(window.setTimeout(tick, 1000));
  }, 700));
};

const start = () => {
  stop();
  audio ??= window.AudioContext ? new AudioContext() : undefined;
  score.value = hits.value = streak.value = bestStreak.value = 0;
  left.value = ROUND_SECONDS;
  count.value = 3;
  marks.value = [];
  target.value = undefined;
  phase.value = "countdown";
  countdown();
};

const open = () => {
  visible.value = true;
  start();
};

const addMark = (x: string, y: string, text: string, tone: string) => marks.value.push({ id: nextId++, x, y, text, tone });

const shoot = () => {
  const current = target.value;
  if (!current || phase.value !== "running") return;
  if (current.ally) {
    score.value = Math.max(0, score.value - ALLY_PENALTY);
    streak.value = 0;
    shake.value = true;
    addMark(current.x, current.y, `-${ALLY_PENALTY} aliado!`, "bad");
    beep(110, 0.35, "sawtooth");
    navigator.vibrate?.([80, 40, 80]);
  } else {
    hits.value++;
    streak.value++;
    bestStreak.value = Math.max(bestStreak.value, streak.value);
    score.value += multiplier.value;
    addMark(current.x, current.y, `+${multiplier.value}`, "good");
    beep(520 + multiplier.value * 160);
    navigator.vibrate?.(25);
  }
  spawn();
};

// clique gerado pelo teclado (detail 0); toque e mouse já atiraram no pointerdown
const keyShoot = (event: MouseEvent) => {
  if (event.detail === 0) shoot();
};

const miss = (event: PointerEvent) => {
  if (phase.value !== "running") return;
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  streak.value = 0;
  addMark(`${event.clientX - box.left}px`, `${event.clientY - box.top}px`, "errou", "miss");
  beep(180, 0.06);
};

onUnmounted(() => {
  stop();
  audio?.close();
});
</script>

<style scoped>
.range {
  position: relative;
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  align-content: center;
  align-items: center;
  gap: clamp(2rem, 5vw, 5rem);
  height: 100svh;
  min-height: 36rem;
  padding: 3rem clamp(1.5rem, 6vw, 6rem);
  overflow: hidden;
  color: var(--p-surface-0);
  background:
    linear-gradient(color-mix(in srgb, var(--p-yellow-500) 9%, transparent) 1px, transparent 1px) 0 0 / 100% 3.5rem,
    linear-gradient(90deg, color-mix(in srgb, var(--p-yellow-500) 9%, transparent) 1px, transparent 1px) 0 0 / 3.5rem 100%,
    radial-gradient(circle at 28% 50%, color-mix(in srgb, var(--p-red-600) 30%, transparent), transparent 45%),
    var(--p-surface-950);
}

/* faixas de zona de risco no topo e na base, nas cores do time */
.range::before,
.range::after {
  content: "";
  position: absolute;
  inset: 0 0 auto;
  height: 0.75rem;
  background: repeating-linear-gradient(-45deg, var(--p-yellow-500) 0 1rem, var(--p-surface-950) 1rem 2rem);
}

.range::after {
  inset: auto 0 0;
}

.briefing {
  /* cantoneiras de mira em volta do painel */
  --corner: linear-gradient(var(--p-yellow-500) 0 0);
  padding: clamp(1.25rem, 3vw, 2.5rem);
  background:
    var(--corner) 0 0 / 2rem 3px, var(--corner) 0 0 / 3px 2rem,
    var(--corner) 100% 0 / 2rem 3px, var(--corner) 100% 0 / 3px 2rem,
    var(--corner) 0 100% / 2rem 3px, var(--corner) 0 100% / 3px 2rem,
    var(--corner) 100% 100% / 2rem 3px, var(--corner) 100% 100% / 3px 2rem,
    color-mix(in srgb, var(--p-surface-900) 85%, transparent);
  background-repeat: no-repeat;
}

li + li {
  border-top: 1px dashed color-mix(in srgb, var(--p-yellow-500) 45%, transparent);
}

li i {
  color: var(--p-yellow-500);
  font-size: 1.75rem;
}

/* alvo do jogo; encolhe em telas baixas */


.face.empty {
  background: none;
}

h2,
h3,
dt,
.hud,
.hud *,
.count,
.count span,
.rank,
.total,
.mark {
  font-family: "Barlow Condensed", sans-serif;
  font-weight: 900;
  text-transform: uppercase;
}

.game {
  display: flex;
  flex-direction: column;
  height: 100%;
  user-select: none;
  -webkit-user-select: none;
}

.hot {
  color: var(--p-yellow-500);
}

.controls .p-button {
  width: 2.75rem;
  height: 2.75rem;
  color: var(--p-surface-0);
}

.arena {
  position: relative;
  flex: 1;
  overflow: hidden;
  background:
    linear-gradient(color-mix(in srgb, var(--p-surface-0) 8%, transparent) 1px, transparent 1px) 0 0 / 100% 3rem,
    linear-gradient(90deg, color-mix(in srgb, var(--p-surface-0) 8%, transparent) 1px, transparent 1px) 0 0 / 3rem 100%,
    radial-gradient(circle at 50% 40%, var(--p-surface-800), var(--p-surface-950) 75%);
  cursor: crosshair;
  touch-action: none;
}

.target {
  position: absolute;
  width: var(--target);
  height: var(--target);
  padding: 0;
  translate: -50% -50%;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: crosshair;
}

.target:focus-visible {
  outline: 3px solid var(--p-yellow-500);
  outline-offset: 4px;
}

.face {
  display: grid;
  box-sizing: border-box;
  place-items: center;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: radial-gradient(circle, var(--p-red-600) 0 18%, var(--p-surface-0) 19% 38%, var(--p-red-600) 39% 58%, var(--p-surface-0) 59% 76%, var(--p-red-600) 77%);
  box-shadow: 0 0 2rem var(--p-red-600);
}

/* aliado: mesmo disco e mesmo anel tracejado do alvo, com o brasão no lugar das faixas */
.face.friendly,
.ally .face {
  background: var(--p-surface-0);
}

.ally .face {
  box-shadow: 0 0 2rem var(--p-yellow-500);
}

.target::before,
.face.mini::before {
  content: "";
  position: absolute;
  inset: -0.5rem;
  border: 2px dashed color-mix(in srgb, var(--p-yellow-500) 75%, transparent);
  border-radius: 50%;
  pointer-events: none;
}

/* nas regras os exemplos são miniaturas do alvo: mesmo estilo, sem brilho, para o texto liderar */
.face.mini {
  position: relative;
  width: 2.75rem;
  height: 2.75rem;
  box-shadow: none;
}

.face.mini::before {
  inset: -0.4rem;
  border-width: 1px;
}

/* visor: linhas de varredura e escurecimento nas bordas */
.arena::after {
  content: "";
  position: absolute;
  inset: 0;
  background:
    repeating-linear-gradient(transparent 0 3px, rgb(0 0 0 / 18%) 3px 4px),
    radial-gradient(transparent 55%, rgb(0 0 0 / 65%));
  pointer-events: none;
}

.mark {
  position: absolute;
  translate: -50% -50%;
  font-size: 2rem;
  white-space: nowrap;
  pointer-events: none;
  animation: rise-out 600ms cubic-bezier(0.23, 1, 0.32, 1) forwards;
}

.good {
  color: var(--p-yellow-500);
  font-size: 3rem;
}

.bad {
  color: var(--p-red-400);
}

.miss {
  color: var(--p-surface-300);
  font-size: 1.25rem;
}

@keyframes rise-out {
  to {
    transform: translateY(-3.5rem);
    opacity: 0;
  }
}

@media (max-width: 52rem) {
  .range {
    grid-template-columns: 1fr;
    gap: 2.25rem;
    padding: 1.75rem 1.25rem;
  }

  .briefing {
    padding: 1rem;
    font-size: 0.875rem;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .face {
    animation: pop 160ms cubic-bezier(0.23, 1, 0.32, 1);
  }

  .count span {
    animation: pop 400ms cubic-bezier(0.23, 1, 0.32, 1);
  }

  .shake {
    animation: shake 300ms;
  }
}

@keyframes pop {
  from {
    transform: scale(0.6);
    opacity: 0;
  }
}

@keyframes shake {
  25% {
    transform: translateX(-0.75rem);
  }

  75% {
    transform: translateX(0.75rem);
  }
}
</style>
