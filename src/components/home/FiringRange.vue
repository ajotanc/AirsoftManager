<template>
  <section class="range" aria-labelledby="range-title">
    <div class="intro">
      <h2 id="range-title">Estande de tiro</h2>
      <p>{{ ROUND_SECONDS }} segundos de pista quente. Derrube os alvos, poupe os aliados e prove sua patente.</p>
      <Button label="Entrar no estande" severity="warn" size="large" @click="open" />
      <p v-if="best" class="best">Seu recorde: <b>{{ best }} pontos</b></p>
    </div>

    <div class="briefing">
      <h3>Regras de engajamento</h3>
      <ul>
        <li><span class="face mini" aria-hidden="true"></span><span>Alvo vermelho: pontua, e cada 5 seguidos sobem o combo até x4.</span></li>
        <li><span class="face mini friendly" aria-hidden="true"><img src="/images/exd.webp" alt="" /></span><span>Aliado: perde {{ ALLY_PENALTY }} pontos e o combo.</span></li>
        <li><span class="face mini empty" aria-hidden="true"><i class="ri-focus-3-line"></i></span><span>Tiro fora ou alvo que escapa zera o combo.</span></li>
      </ul>
      <h3>Patentes</h3>
      <dl>
        <div v-for="rank in [...RANKS].reverse()" :key="rank.title">
          <dt>{{ rank.title }}</dt>
          <dd>{{ rank.min }}+ pontos</dd>
        </div>
      </dl>
    </div>

    <Dialog v-model:visible="visible" modal block-scroll :show-header="false" aria-label="Estande de tiro"
      :style="{ width: '100vw', height: '100dvh', maxHeight: '100dvh', margin: 0, border: 0, borderRadius: 0 }"
      :content-style="{ height: '100%', padding: 0, background: 'var(--p-surface-950)', color: 'var(--p-surface-0)' }"
      @hide="stop">
      <div class="game">
        <div class="hud">
          <span>Pontos <b>{{ score }}</b></span>
          <span :class="{ hot: multiplier > 1 }">Combo <b>x{{ multiplier }}</b></span>
          <span>Tempo <b>{{ left }}s</b></span>
          <div class="controls">
            <Button :icon="muted ? 'ri-volume-mute-line' : 'ri-volume-up-line'" text rounded severity="secondary"
              :aria-label="muted ? 'Ligar o som' : 'Desligar o som'" :aria-pressed="muted" @click="muted = !muted" />
            <Button icon="ri-close-line" text rounded severity="secondary" aria-label="Sair do estande"
              @click="visible = false" />
          </div>
        </div>
        <div class="timer" aria-hidden="true">
          <span :style="{ transform: `scaleX(${left / ROUND_SECONDS})` }"></span>
        </div>

        <div class="arena" :class="{ shake }" @pointerdown="miss" @animationend.self="shake = false">
          <p v-if="phase === 'countdown'" class="count" role="status">
            <span :key="count">{{ count }}</span>
          </p>

          <Button v-else-if="phase === 'running' && target" unstyled class="target"
            :class="{ ally: target.ally }" :aria-label="target.ally ? 'Aliado: não atire' : 'Alvo: atirar'"
            :style="{ left: target.x, top: target.y }" @pointerdown.stop="shoot" @click="keyShoot">
            <span :key="target.id" class="face">
              <img v-if="target.ally" src="/images/exd.webp" alt="" draggable="false" />
            </span>
          </Button>

          <div v-else-if="phase === 'over'" class="panel" role="status" @pointerdown.stop>
            <p class="rank">{{ rankFor(score) }}</p>
            <p class="total">{{ score }} pontos</p>
            <p class="stats">{{ hits }} acertos · melhor sequência {{ bestStreak }}{{ record ? ' · novo recorde!' : '' }}</p>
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

h3 {
  margin: 0 0 1rem;
  color: var(--p-yellow-500);
  font-size: 1.75rem;
}

ul {
  margin: 0 0 2rem;
  padding: 0;
  list-style: none;
}

li + li {
  border-top: 1px dashed color-mix(in srgb, var(--p-yellow-500) 45%, transparent);
}

li {
  display: grid;
  grid-template-columns: 3.75rem 1fr;
  align-items: center;
  gap: 1rem;
  padding: 1.1rem 0;
  line-height: 1.5;
}

li .face {
  justify-self: center;
}

li i {
  color: var(--p-yellow-500);
  font-size: 1.75rem;
}

/* alvo do jogo; encolhe em telas baixas */
.game {
  --target: min(4.25rem, 9svh);
}


.face.empty {
  background: none;
}

dl {
  margin: 0;
}

dl div {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.5rem 0;
  border-top: 1px dashed color-mix(in srgb, var(--p-yellow-500) 45%, transparent);
}

dt {
  font-size: 1.25rem;
}

dd {
  margin: 0;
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

h2 {
  margin: 0;
  font-size: clamp(4rem, 9vw, 9rem);
  line-height: 0.9;
}

.intro p {
  max-width: 32rem;
  margin: 1.25rem 0 2rem;
  font-size: 1.25rem;
  line-height: 1.6;
}

.intro .best {
  margin: 1rem 0 0;
  color: var(--p-yellow-500);
}

.game {
  display: flex;
  flex-direction: column;
  height: 100%;
  user-select: none;
  -webkit-user-select: none;
}

.hud {
  display: flex;
  align-items: center;
  gap: clamp(0.75rem, 4vw, 3rem);
  padding: max(0.5rem, env(safe-area-inset-top)) 0.75rem 0.5rem;
  font-size: clamp(1rem, 4vw, 1.5rem);
}

.hud > span {
  display: flex;
  flex-direction: column;
  line-height: 1;
}

.hud b {
  font-size: 1.6em;
  font-variant-numeric: tabular-nums;
}

.hot {
  color: var(--p-yellow-500);
}

.controls {
  display: flex;
  margin-left: auto;
}

.controls .p-button {
  width: 2.75rem;
  height: 2.75rem;
  color: var(--p-surface-0);
}

.timer {
  height: 0.5rem;
  background: var(--p-surface-800);
}

.timer span {
  display: block;
  height: 100%;
  background: var(--p-yellow-500);
  transform-origin: left;
  transition: transform 1s linear;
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

.face img {
  width: 92%;
  height: 92%;
  object-fit: contain;
  pointer-events: none;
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

.count {
  display: grid;
  place-items: center;
  height: 100%;
  margin: 0;
  color: var(--p-yellow-500);
  font-size: min(50vw, 45dvh);
}

.panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  height: 100%;
  padding: 1rem;
  text-align: center;
  cursor: default;
}

.rank,
.total,
.stats {
  margin: 0;
}

.rank {
  color: var(--p-yellow-500);
  font-size: clamp(3rem, 12vw, 7rem);
  line-height: 0.9;
}

.total {
  font-size: 2.5rem;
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

  h2 {
    font-size: min(13vw, 7svh);
  }

  .intro p {
    margin: 0.75rem 0 1.5rem;
    font-size: 1rem;
    line-height: 1.45;
  }

  .intro .best {
    margin: 0.5rem 0 0;
  }

  .briefing {
    padding: 1rem;
    font-size: 0.875rem;
  }

  h3 {
    margin-bottom: 0.5rem;
    font-size: 1.25rem;
  }

  ul {
    margin-bottom: 1.25rem;
  }

  li {
    line-height: 1.35;
  }

  dl {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
  }

  dl div {
    flex-direction: column;
    gap: 0;
  }

  dt {
    font-size: 1rem;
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
