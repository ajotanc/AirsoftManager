<template>
  <div class="home">
    <header @pointermove="tilt">
      <div class="copy">
        <h1 class="display">
          <span v-for="(word, index) in HEADLINE" :key="word" class="word"><span :style="{ '--step': index }">{{ word }}</span>
          </span>
        </h1>
        <p class="rise" style="--step: 5">Onde a estratégia encontra a irmandade. O comando absoluto do seu arsenal e da sua honra em campo.</p>
      <div class="actions rise" style="--step: 6">
        <Button v-bind="registration" severity="warn" size="large" :class="{ 'closed-cta': registration.disabled }" @click="router.push('/register')" />
        <Button label="Área do operador" severity="secondary" size="large" outlined
          class="line-cta" @click="router.push('/login')" />
      </div>
      </div>
      <div class="photo">
        <img src="/images/background.webp" alt="Dois operadores do Êxodo equipados" width="1920" height="1080"
          fetchpriority="high" />
        <Embers />
      </div>
      <img class="crest rise" style="--step: 4" src="/images/exd.webp" :alt="TEAM_NAME" width="420" height="420" />
    </header>
    <main>
    <div class="tape display" aria-hidden="true">
      <div>
        <span v-for="n in 4" :key="n">{{ TEAM_MOTTO }} ★ União ★ Lealdade ★ Respeito ★ </span>
      </div>
    </div>
    <section class="manifesto">
      <p class="display">
        <span v-for="(word, index) in MANIFESTO" :key="index">{{ `${word} ` }}</span>
      </p>
    </section>
    <ol class="doctrine">
      <li v-for="item in VALUES" :key="item.name" :class="item.tone">
        <h2 class="display">{{ item.name }}</h2>
        <p>{{ item.text }}</p>
      </li>
    </ol>
    <section class="scope" aria-labelledby="base-title">
      <div class="lens">
        <img src="/images/field.webp" alt="Vista aérea de um campo de jogo: galpão cercado de mata" width="1600"
          height="1212" loading="lazy" />
        <div>
          <h2 id="base-title" class="display">Base de operações</h2>
          <ul class="tags">
            <li>Salvador/BA</li>
            <li>Arena Nego Bom</li>
          </ul>
        </div>
      </div>
    </section>
    <FiringRange>
      <Button v-bind="registration" severity="secondary" outlined size="large" class="line-cta"
        :class="{ 'closed-cta': registration.disabled }" @click="router.push('/register')" />
    </FiringRange>
    <div class="split">
    <section class="base" aria-label="Mapa da arena">
      <iframe title="Mapa da base de operações" loading="lazy" referrerpolicy="no-referrer-when-downgrade"
        src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d4653.956354439633!2d-38.3188768!3d-12.890397799999997!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x71617004427c87f%3A0xdaab4516ec4dc77d!2sArena%20Nego%20Bom!5e1!3m2!1spt-BR!2sbr!4v1775841685770!5m2!1spt-BR!2sbr"></iframe>
    </section>
    <section class="lawful">
      <div class="legal">
        <img src="/images/fbda_black.webp" alt="FBDA" width="180" height="120" loading="lazy" />
        <div>
          <h2 class="display">Esporte legalizado</h2>
          <p>Incentivamos a prática legal do Airsoft. Orientamos e exigimos que nossos operadores busquem a regularização
            junto à <strong>FBDA</strong>.</p>
          <p>A legitimidade operacional fundamenta-se no estrito cumprimento da legislação brasileira. O Airsoft é uma
            modalidade esportiva regulamentada pela <a
              href="https://mariz.eti.br/Portaria%2002_10-CoLog%20-%20Simulacro.pdf" target="_blank"
              rel="noopener noreferrer">Portaria nº 002-COLOG (26/02/2010)</a> e pelo <a
              href="https://www2.camara.leg.br/legin/fed/decret/2019/decreto-10030-30-setembro-2019-789175-publicacaooriginal-159118-pe.html"
              target="_blank" rel="noopener noreferrer">Decreto Federal nº 10.030 (30/09/2019)</a>, o atual
            <b>R-105</b>. Tais dispositivos, em conjunto com o seu <b>Anexo I</b>, classificam nossos equipamentos como
            Produtos Controlados pelo <b>Exército (PCE)</b>, estabelecendo as diretrizes mandatórias para sua posse e
            utilização.</p>
        </div>
      </div>
    </section>
    </div>
    </main>
    <footer>
      <div class="signature">
        <img src="/images/exd.webp" alt="" width="64" height="64" loading="lazy" />
        <div>
          <strong>{{ TEAM_NAME }}</strong>
          <span>{{ TEAM_MOTTO }}</span>
        </div>
      </div>
      <div class="credits">
        <span>AJOTA {{ year }} &copy; {{ description }}</span>
        <nav aria-label="Documentos">
          <RouterLink to="/privacy">Privacidade</RouterLink>
          <RouterLink to="/terms">Termos</RouterLink>
        </nav>
      </div>
      <div class="socials">
        <a v-for="social in SOCIALS" :key="social.label" :href="social.url" :aria-label="social.label" target="_blank"
          rel="noopener noreferrer">
          <i :class="social.icon" aria-hidden="true"></i>
        </a>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-900.css";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Embers from "@/components/home/Embers.vue";
import FiringRange from "@/components/home/FiringRange.vue";
import { TEAM_NAME, TEAM_MOTTO } from "@/constants/airsoft";
import { checkRegistrationPeriod } from "@/functions/utils";

const router = useRouter();

const registration = computed(() => {
  const isOpen = checkRegistrationPeriod();
  return {
    label: isOpen ? 'Alistar-se agora' : 'Recrutamento encerrado',
    disabled: !isOpen
  };
});

const VALUES = [
  { name: 'União', tone: 'gold', text: 'Jogamos como um só time. Cada operador conta com quem está ao lado, dentro e fora de campo.' },
  { name: 'Lealdade', tone: 'red', text: 'Ninguém fica para trás. O compromisso com o time vale mais que o placar.' },
  { name: 'Respeito', tone: 'navy', text: 'Hit se acusa, regra se cumpre e todo adversário é tratado com honra.' },
];

const HEADLINE = ['Ninguém', 'fica', 'para', 'trás.'];
const MANIFESTO = `O ${TEAM_NAME} não é um time de fim de semana. Somos uma estrutura forjada na dedicação e no respeito mútuo. Nossa doutrina nos acompanha em qualquer campo.`.split(' ');

// profundidade no topo: o CSS usa a posição do ponteiro (só mouse)
const tilt = (event: PointerEvent) => {
  if (event.pointerType !== 'mouse') return;
  const header = event.currentTarget as HTMLElement;
  header.style.setProperty('--x', `${event.clientX / window.innerWidth - 0.5}`);
  header.style.setProperty('--y', `${event.clientY / window.innerHeight - 0.5}`);
};

const SOCIALS = [
  { label: 'Instagram', icon: 'ri-instagram-line', url: 'https://instagram.com/exodoairsoft' },
  { label: 'WhatsApp', icon: 'ri-whatsapp-line', url: 'https://wa.me/5571999999999' },
  { label: 'TikTok', icon: 'ri-tiktok-line', url: 'https://tiktok.com/exodoairsoft' },
];

const year = new Date().getFullYear();
const description = import.meta.env.VITE_TITLE;
</script>

<style scoped>
.home {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  /* clip em vez de hidden: hidden criaria um contêiner de rolagem e quebraria a revelação por view() */
  overflow-x: clip;
  background: var(--p-surface-0);
  color: var(--p-surface-950);
}

/* o `*` global fixa a fonte em cada elemento: os filhos também precisam da fonte de título */
.display,
.display span {
  font-family: "Barlow Condensed", sans-serif;
  font-weight: 900;
  text-transform: uppercase;
}

header {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: minmax(0, 1fr);
  height: 100svh;
  min-height: 38rem;
}

.copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  gap: 1.5rem;
  padding: 3rem clamp(1.25rem, 5vw, 5rem);
}

h1 {
  margin: 0;
  font-size: clamp(3.5rem, min(10vw, 15svh), 12rem);
  line-height: 0.86;
}

/* o brasão fica sobre a divisa inclinada entre o lado branco e os operadores */
.crest {
  position: absolute;
  top: 50%;
  left: 53%;
  z-index: 1;
  width: min(27vw, 56svh);
  height: auto;
  translate: -50% -50%;
  pointer-events: none;
  filter: drop-shadow(0 1rem 2.5rem rgb(0 0 0 / 65%));
}

.word {
  display: block;
  overflow: hidden;
  /* folga para o til e o acento não serem cortados pela máscara */
  padding-top: 0.14em;
  margin-top: -0.14em;
}

.word > span {
  display: block;
  font-family: "Barlow Condensed", sans-serif;
}

.word:last-child > span {
  color: var(--p-red-600);
}

.copy p {
  max-width: 28rem;
  margin: 0;
  font-size: 1.125rem;
  line-height: 1.6;
}

.photo {
  position: relative;
  background: var(--p-surface-950);
  clip-path: polygon(12% 0, 100% 0, 100% 100%, 0 100%);
}

.photo > img:not(.crest) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.manifesto {
  display: grid;
  align-content: center;
  min-height: 100svh;
  padding: 6rem clamp(1.25rem, 5vw, 5rem);
  background: var(--p-surface-950);
  color: var(--p-surface-0);
}

.manifesto p {
  max-width: 70rem;
  margin: 0 auto;
  font-size: clamp(2.5rem, 6vw, 6rem);
  line-height: 1.05;
}

.tape {
  position: relative;
  z-index: 1;
  /* margem negativa igual à metade da altura: topo e manifesto se encontram atrás da faixa inclinada, sem fresta */
  margin: calc(-0.75em - 0.75rem) -2rem;
  padding-block: 0.75rem;
  line-height: 1.5;
  overflow: hidden;
  rotate: -1.5deg;
  background: var(--p-red-600);
  color: var(--p-surface-0);
  font-size: clamp(2rem, 4vw, 3.5rem);
  white-space: nowrap;
}

.tape > div {
  display: inline-flex;
  gap: 0.4em;
}


.doctrine {
  display: grid;
  grid-template-rows: repeat(3, 1fr);
  min-height: 100svh;
  margin: 0;
  padding: 0;
  list-style: none;
}

.doctrine li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2rem;
  padding: 1.5rem clamp(1.25rem, 5vw, 5rem);
  overflow: hidden;
}

.doctrine .gold {
  background: var(--p-yellow-500);
}

.doctrine .red {
  background: var(--p-red-600);
  color: var(--p-surface-0);
}

.doctrine .navy {
  background: var(--p-surface-900);
  color: var(--p-surface-0);
}

h2 {
  margin: 0;
  font-size: clamp(3rem, 11vw, 10rem);
}

.doctrine p {
  flex: 0 1 28rem;
  margin: 0;
  font-size: 1.25rem;
  line-height: 1.6;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.line-cta.p-button {
  color: inherit;
  border-color: currentColor;
}

.closed-cta.p-button:disabled {
  opacity: 1;
  color: var(--p-surface-0);
  background: var(--p-surface-950);
  border: 1px dashed var(--p-surface-300);
}

/* resposta ao toque: o botão cede um pouco enquanto está pressionado */
.actions .p-button {
  transition: background-color 200ms ease, border-color 200ms ease, color 200ms ease, transform 160ms var(--ease-out);
}

.actions .p-button:not(:disabled):active {
  transform: scale(0.97);
}

.lawful h2 {
  font-size: clamp(3rem, 7vw, 6rem);
  line-height: 0.95;
}

.scope {
  position: relative;
  background: var(--p-surface-950);
  color: var(--p-surface-0);
}

.lens {
  position: relative;
  display: grid;
  place-items: center;
  height: 100svh;
  overflow: hidden;
  text-align: center;
}

.lens > img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(0.6);
}

.lens > div {
  position: relative;
  padding-inline: 1rem;
  text-shadow: 0 0.25rem 1.5rem var(--p-surface-950);
}

.lens h2 {
  font-size: clamp(4rem, 12vw, 12rem);
  line-height: 0.9;
}

.lens .tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.75rem;
  margin: 1.5rem 0 0;
  padding: 0;
  list-style: none;
}

.lens li {
  padding: 0.25rem 1.25rem;
  background: var(--p-yellow-500);
  color: var(--p-surface-950);
  font-size: 1.5rem;
  font-weight: 700;
  text-shadow: none;
}

.split {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: minmax(0, 1fr);
  height: 100svh;
  min-height: 40rem;
}

.lawful {
  display: grid;
  align-content: center;
}

.lawful .legal {
  padding-block: 2rem;
  gap: 1.5rem;
}

.lawful .legal > div {
  flex: 0 0 100%;
}

iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}

.legal {
  display: flex;
  flex-wrap: wrap;
  gap: 3rem;
  padding: 5rem clamp(1.25rem, 5vw, 5rem);
}

.legal img {
  object-fit: contain;
}

.legal > div {
  flex: 1 1 20rem;
}

.legal p {
  max-width: 65ch;
  line-height: 1.65;
}

.legal a {
  color: inherit;
  font-weight: 700;
}

footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 2rem;
  padding: 2.5rem clamp(1.25rem, 5vw, 5rem);
  background: var(--p-surface-950);
  border-top: 0.375rem solid var(--p-red-600);
  color: var(--p-surface-0);
  font-size: 0.875rem;
}

.signature {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.signature div,
.credits {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.credits nav {
  display: flex;
  gap: 1.5rem;
}

footer a {
  color: inherit;
}

.credits a {
  padding-block: 0.5rem;
}

.socials {
  display: flex;
  gap: 0.25rem;
  font-size: 1.5rem;
}

.socials a {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  transition: transform 160ms var(--ease-out);
}

.socials a:active {
  transform: scale(0.92);
}

.line-cta.p-button:not(:disabled):hover {
  color: inherit;
  border-color: currentColor;
  background: color-mix(in srgb, currentColor 14%, transparent);
}

a:focus-visible,
iframe:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}

@media (prefers-reduced-motion: no-preference) {
  .rise {
    animation: rise 600ms var(--ease-out) both;
    animation-delay: calc(var(--step, 0) * 80ms);
  }

  .word > span {
    animation: slam 700ms var(--ease-out) both;
    animation-delay: calc(var(--step) * 110ms + 150ms);
  }

  .photo {
    animation: cut 900ms var(--ease-out) both;
  }

  .photo > img:not(.crest) {
    translate: calc(var(--x, 0) * -2rem) calc(var(--y, 0) * -1.25rem);
    scale: 1.07;
    transition: translate 600ms var(--ease-out);
  }

  @supports (animation-timeline: view()) {
    .reveal {
      animation: rise linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 60%;
    }

    .tape > div {
      animation: run linear both;
      animation-timeline: scroll(root);
    }

    .manifesto span {
      animation: light linear both;
      animation-timeline: view();
      animation-range: entry 40% cover 45%;
    }

    .doctrine h2 {
      animation: charge linear both;
      animation-timeline: view();
      animation-range: entry 0% cover 40%;
    }

    .scope {
      view-timeline: --scope block;
    }

    .lens {
      animation: open linear both;
      animation-timeline: --scope;
      /* a mira termina de abrir quando a seção preenche a tela, sem prender a rolagem */
      animation-range: entry 20% entry 100%;
    }

    .lens > img {
      animation: zoom linear both;
      animation-timeline: --scope;
    }
  }
}

@keyframes slam {
  from {
    transform: translateY(110%);
  }
}

@keyframes cut {
  from {
    clip-path: polygon(100% 0, 100% 0, 100% 100%, 100% 100%);
  }
}

@keyframes run {
  to {
    transform: translateX(-60%);
  }
}

@keyframes light {
  from {
    /* apagada, mas ainda dentro do contraste AA sobre o azul */
    opacity: 0.5;
  }
}

@keyframes charge {
  from {
    transform: translateX(-60%);
  }
}

@keyframes open {
  from {
    clip-path: circle(12% at 50% 50%);
  }

  to {
    clip-path: circle(75% at 50% 50%);
  }
}

@keyframes zoom {
  from {
    transform: scale(1.6);
  }
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}

@media (min-width: 52.01rem) {
  /* reserva o espaço do brasão para o texto não passar por baixo dele */
  .copy {
    padding-right: 11vw;
  }

  h1 {
    font-size: clamp(3.5rem, min(9vw, 15svh), 12rem);
  }
}

@media (max-width: 52rem) {
  .split {
    grid-template-columns: 1fr;
    grid-template-rows: 45svh auto;
    height: auto;
    min-height: 100svh;
  }

  .copy p {
    font-size: 1rem;
    line-height: 1.5;
  }

  .copy .actions {
    align-self: stretch;
    gap: 0.75rem;
    margin-top: 0.5rem;
  }

  /* os dois dividem a largura; um rótulo longo quebra para a linha de baixo */
  .copy .actions .p-button {
    flex: 1 1 9rem;
  }

  .doctrine li {
    padding-block: 0.75rem;
  }

  .doctrine li p {
    font-size: 1rem;
    line-height: 1.5;
  }

  .legal {
    gap: 1rem;
    padding-block: 2rem;
    font-size: 0.875rem;
  }

  .legal img {
    width: 8rem;
    height: auto;
  }

  .legal > div {
    flex: 0 0 100%;
  }

  .legal p {
    line-height: 1.5;
  }

  header {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(0, 1fr) auto;
    min-height: 36rem;
  }

  .doctrine li {
    gap: 0.5rem;
    justify-content: center;
    flex-direction: column;
    align-items: flex-start;
  }

  .doctrine p {
    flex-basis: auto;
  }

  .copy {
    gap: 1rem;
    padding: 1.5rem 1.5rem 4.5rem;
  }

  h1 {
    font-size: min(15vw, 8svh);
  }

  .word {
    display: inline-block;
    margin-right: 0.2em;
  }

  /* no celular o brasão se centraliza na linha da foto (a primeira do grid) */
  .crest {
    grid-area: 1 / 1 / 2 / 2;
    top: 62%;
    left: 50%;
    width: auto;
    height: min(68%, 62vw);
  }

  .photo {
    order: -1;
    height: auto;
    clip-path: polygon(0 0, 100% 0, 100% 90%, 0 100%);
  }
}
</style>
