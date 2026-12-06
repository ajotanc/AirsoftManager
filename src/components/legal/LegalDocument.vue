<template>
  <div class="legal">
    <a href="#legal-content" class="absolute -left-249.75 focus:py-2 focus:px-3 focus:left-4 focus:top-4 focus:z-10 focus:bg-exd-bg focus:border-2 focus:border-exd-accent focus:rounded-lg">Pular para o conteúdo</a>

    <main :aria-labelledby="`${id}-title`">

    <header class="legal-header">
      <RouterLink to="/" class="inline-block mb-4 text-exd-accent underline-offset-[0.2em]">← Voltar ao início</RouterLink>
      <h1 :id="`${id}-title`" class="mx-0 mt-0 mb-1 text-[1.75rem] leading-tight text-balance">{{ title }}</h1>
      <p class="mx-0 mt-0 mb-5 text-exd-muted text-[0.875rem]">Atualizada em {{ LEGAL_UPDATED_AT }} · versão {{ LEGAL_VERSION }}</p>
      <nav class="legal-toc py-4 px-5 bg-exd-bg-muted border border-exd-border rounded-xl" aria-label="Neste documento">
        <ol class="m-0 pl-5 columns-2 gap-x-8 max-[641px]:columns-1">
          <li v-for="section in sections" :key="section.id"><a class="text-exd-accent underline-offset-[0.2em]" :href="`#${section.id}`">{{ section.title }}</a></li>
        </ol>
      </nav>
    </header>

    <div id="legal-content">
      <section class="mt-8 scroll-mt-4" v-for="section in sections" :id="section.id" :key="section.id" :aria-labelledby="`${section.id}-h`">
        <h2 class="mx-0 mt-0 mb-2 text-[1.25rem] leading-[1.3]" :id="`${section.id}-h`">{{ section.title }}</h2>
        <p class="mx-0 mt-0 mb-3 max-w-[68ch]" v-for="(text, index) in section.paragraphs" :key="index">{{ text }}</p>
        <ul class="mx-0 mt-0 mb-3 max-w-[68ch] pl-5" v-if="section.items">
          <li v-for="(item, index) in section.items" :key="index">{{ item }}</li>
        </ul>
      </section>
    </div>

    </main>

    <!-- fora do <main>: assim é o rodapé da página (landmark contentinfo) -->
    <footer class="legal-footer flex flex-wrap gap-6 mt-12 pt-4 border-t border-t-(--p-content-border-color)">
      <RouterLink to="/privacy">Política de Privacidade</RouterLink>
      <RouterLink to="/terms">Termos de Uso</RouterLink>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { LEGAL_UPDATED_AT, LEGAL_VERSION, type ILegalSection } from "@/constants/legal";

defineProps<{
  id: string;
  title: string;
  sections: ILegalSection[];
}>();
</script>

<style scoped>
.legal {
  width: 100%;
  max-width: 46rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  color: var(--p-text-color);
  line-height: 1.7;
}

.legal-footer a {
  color: var(--p-primary-color);
  text-underline-offset: 0.2em;
}

:is(.legal a, .legal-toc a):focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 3px;
  border-radius: 2px;
}
</style>
