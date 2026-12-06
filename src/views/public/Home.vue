<template>
  <div class="home">
    <header class="relative grid grid-cols-[1fr_1fr] grid-rows-[minmax(0,1fr)] h-svh min-h-152 max-[52.01rem]:grid-cols-[1fr] max-[52.01rem]:grid-rows-[minmax(0,1fr)_auto] max-[52.01rem]:min-h-144" @pointermove="tilt">
      <div class="copy py-12 px-[clamp(1.25rem,5vw,5rem)] min-w-0 flex flex-col justify-center items-start gap-6 min-[52.01rem]:pr-[11vw] max-[52.01rem]:px-6 max-[52.01rem]:gap-4 max-[52.01rem]:pt-6 max-[52.01rem]:pb-18">
        <h1 class="m-0 font-['Barlow_Condensed',sans-serif] font-black uppercase text-[clamp(3.5rem,min(10vw,15svh),12rem)] leading-[0.86] min-[52.01rem]:text-[clamp(3.5rem,min(9vw,15svh),12rem)] max-[52.01rem]:text-[min(15vw,8svh)]">
          <span v-for="(word, index) in HEADLINE" :key="word" class="word font-['Barlow_Condensed',sans-serif] font-black uppercase block overflow-hidden pt-[0.14em] mt-[-0.14em] max-[52.01rem]:inline-block max-[52.01rem]:mr-[0.2em]"><span class="font-['Barlow_Condensed',sans-serif] font-black uppercase block" :style="{ '--step': index }">{{ word }}</span>
          </span>
        </h1>
        <p class="rise m-0 max-w-md text-[1.125rem] leading-[1.6] max-[52.01rem]:text-[1rem] max-[52.01rem]:leading-normal [--step:5]">Onde a estratégia encontra a irmandade. O comando absoluto do seu arsenal e da sua honra em campo.</p>
      <div class="actions rise flex flex-wrap gap-3 max-[52.01rem]:self-stretch max-[52.01rem]:gap-3 max-[52.01rem]:mt-2 [--step:6]">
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
      <img class="crest rise absolute top-1/2 left-[53%] z-1 w-[min(27vw,56svh)] h-auto [translate:-50%_-50%] pointer-events-none filter-[drop-shadow(0_1rem_2.5rem_rgb(0_0_0/65%))] max-[52.01rem]:[grid-area:1/1/2/2] max-[52.01rem]:top-[62%] max-[52.01rem]:left-1/2 max-[52.01rem]:w-auto max-[52.01rem]:h-[min(68%,62vw)] [--step:4]" src="/images/exd.webp" :alt="TEAM_NAME" width="420" height="420" />
    </header>
    <main>
    <div class="tape my-[calc(-0.75em-0.75rem)] -mx-8 py-3 font-['Barlow_Condensed',sans-serif] font-black uppercase relative z-1 leading-normal overflow-hidden rotate-[-1.5deg] bg-(--p-red-600) text-exd-bg text-[clamp(2rem,4vw,3.5rem)] whitespace-nowrap" aria-hidden="true">
      <div class="inline-flex gap-[0.4em]">
        <span class="font-['Barlow_Condensed',sans-serif] font-black uppercase" v-for="n in 4" :key="n">{{ TEAM_MOTTO }} ★ União ★ Lealdade ★ Respeito ★ </span>
      </div>
    </div>
    <section class="manifesto py-24 px-[clamp(1.25rem,5vw,5rem)] grid content-center min-h-svh bg-exd-brand text-exd-bg">
      <p class="my-0 mx-auto font-['Barlow_Condensed',sans-serif] font-black uppercase max-w-280 text-[clamp(2.5rem,6vw,6rem)] leading-[1.05]">
        <span class="font-['Barlow_Condensed',sans-serif] font-black uppercase" v-for="(word, index) in MANIFESTO" :key="index">{{ `${word} ` }}</span>
      </p>
    </section>
    <ol class="doctrine m-0 p-0 grid grid-rows-[repeat(3,1fr)] min-h-svh [list-style:none]">
      <li class="py-6 px-[clamp(1.25rem,5vw,5rem)] flex items-center justify-between gap-8 overflow-hidden max-[52.01rem]:py-3 max-[52.01rem]:gap-2 max-[52.01rem]:justify-center max-[52.01rem]:flex-col max-[52.01rem]:items-start" v-for="item in VALUES" :key="item.name" :class="item.tone">
        <h2 class="m-0 font-['Barlow_Condensed',sans-serif] font-black uppercase text-[clamp(3rem,11vw,10rem)]">{{ item.name }}</h2>
        <p class="m-0 flex-[0_1_28rem] text-[1.25rem] leading-[1.6] max-[52.01rem]:text-[1rem] max-[52.01rem]:leading-normal max-[52.01rem]:basis-auto">{{ item.text }}</p>
      </li>
    </ol>
    <section class="scope relative bg-exd-brand text-exd-bg" aria-labelledby="base-title">
      <div class="lens relative grid place-items-center h-svh overflow-hidden text-center">
        <img class="absolute inset-0 w-full h-full object-cover filter-[brightness(0.6)]" src="/images/field.webp" alt="Vista aérea de um campo de jogo: galpão cercado de mata" width="1600"
          height="1212" loading="lazy" />
        <div class="px-4 relative [text-shadow:0_0.25rem_1.5rem_var(--p-surface-950)]">
          <h2 id="base-title" class="m-0 font-['Barlow_Condensed',sans-serif] font-black uppercase text-[clamp(4rem,12vw,12rem)] leading-[0.9]">Base de operações</h2>
          <ul class="mx-0 p-0 flex flex-wrap justify-center gap-3 mt-6 mb-0 [list-style:none]">
            <li class="py-1 px-5 bg-(--p-yellow-500) text-exd-brand text-[1.5rem] font-bold text-shadow-none">Salvador/BA</li>
            <li class="py-1 px-5 bg-(--p-yellow-500) text-exd-brand text-[1.5rem] font-bold text-shadow-none">Arena Nego Bom</li>
          </ul>
        </div>
      </div>
    </section>
    <FiringRange>
      <Button v-bind="registration" severity="secondary" outlined size="large" class="line-cta"
        :class="{ 'closed-cta': registration.disabled }" @click="router.push('/register')" />
    </FiringRange>
    <div class="split grid grid-cols-[1fr_1fr] grid-rows-[minmax(0,1fr)] h-svh min-h-160 max-[52.01rem]:grid-cols-[1fr] max-[52.01rem]:grid-rows-[45svh_auto] max-[52.01rem]:h-auto max-[52.01rem]:min-h-svh">
    <section class="base" aria-label="Mapa da arena">
      <iframe class="block w-full h-full border-0 border-none focus-visible:[outline:2px_solid_currentColor] focus-visible:outline-offset-[3px]" title="Mapa da base de operações" loading="lazy" referrerpolicy="no-referrer-when-downgrade"
        src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d4653.956354439633!2d-38.3188768!3d-12.890397799999997!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x71617004427c87f%3A0xdaab4516ec4dc77d!2sArena%20Nego%20Bom!5e1!3m2!1spt-BR!2sbr!4v1775841685770!5m2!1spt-BR!2sbr"></iframe>
    </section>
    <section class="grid content-center">
      <div class="legal py-8 px-[clamp(1.25rem,5vw,5rem)] gap-6 flex flex-wrap max-[52.01rem]:text-[0.875rem]">
        <img class="object-contain max-[52.01rem]:w-32 max-[52.01rem]:h-auto" src="/images/fbda_black.webp" alt="FBDA" width="180" height="120" loading="lazy" />
        <div class="flex-[0_0_100%]">
          <h2 class="m-0 font-['Barlow_Condensed',sans-serif] font-black uppercase text-[clamp(3rem,7vw,6rem)] leading-[0.95]">Esporte legalizado</h2>
          <p class="max-w-[65ch] leading-[1.65] max-[52.01rem]:leading-normal">Incentivamos a prática legal do Airsoft. Orientamos e exigimos que nossos operadores busquem a regularização
            junto à <strong>FBDA</strong>.</p>
          <p class="max-w-[65ch] leading-[1.65] max-[52.01rem]:leading-normal">A legitimidade operacional fundamenta-se no estrito cumprimento da legislação brasileira. O Airsoft é uma
            modalidade esportiva regulamentada pela <a class="text-inherit font-bold focus-visible:[outline:2px_solid_currentColor] focus-visible:outline-offset-[3px]"
              href="https://mariz.eti.br/Portaria%2002_10-CoLog%20-%20Simulacro.pdf" target="_blank"
              rel="noopener noreferrer">Portaria nº 002-COLOG (26/02/2010)</a> e pelo <a class="text-inherit font-bold focus-visible:[outline:2px_solid_currentColor] focus-visible:outline-offset-[3px]"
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
    <footer class="py-10 px-[clamp(1.25rem,5vw,5rem)] flex flex-wrap items-center justify-between gap-8 bg-exd-brand [border-top:0.375rem_solid_var(--p-red-600)] text-exd-bg text-[0.875rem]">
      <div class="flex items-center gap-4">
        <img src="/images/exd.webp" alt="" width="64" height="64" loading="lazy" />
        <div class="flex flex-col gap-1">
          <strong>{{ TEAM_NAME }}</strong>
          <span>{{ TEAM_MOTTO }}</span>
        </div>
      </div>
      <div class="credits flex flex-col gap-1">
        <span>AJOTA {{ year }} &copy; {{ description }}</span>
        <nav class="flex gap-6" aria-label="Documentos">
          <RouterLink to="/privacy" class="text-inherit focus-visible:[outline:2px_solid_currentColor] focus-visible:outline-offset-[3px]">Privacidade</RouterLink>
          <RouterLink to="/terms" class="text-inherit focus-visible:[outline:2px_solid_currentColor] focus-visible:outline-offset-[3px]">Termos</RouterLink>
        </nav>
      </div>
      <div class="flex gap-1 text-[1.5rem]">
        <a class="text-inherit grid place-items-center w-11 h-11 [transition:transform_160ms_var(--ease-out)] active:transform-[scale(0.92)] focus-visible:[outline:2px_solid_currentColor] focus-visible:outline-offset-[3px]" v-for="social in SOCIALS" :key="social.label" :href="social.url" :aria-label="social.label" target="_blank"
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

/* o brasão fica sobre a divisa inclinada entre o lado branco e os operadores */

.word:last-child > span {
  color: var(--p-red-600);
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

.credits a {
  padding-block: 0.5rem;
}

.line-cta.p-button:not(:disabled):hover {
  color: inherit;
  border-color: currentColor;
  background: color-mix(in srgb, currentColor 14%, transparent);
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

@media (max-width: 52rem) {

  /* os dois dividem a largura; um rótulo longo quebra para a linha de baixo */
  .copy .actions .p-button {
    flex: 1 1 9rem;
  }

  /* no celular o brasão se centraliza na linha da foto (a primeira do grid) */

  .photo {
    order: -1;
    height: auto;
    clip-path: polygon(0 0, 100% 0, 100% 90%, 0 100%);
  }
}
</style>
