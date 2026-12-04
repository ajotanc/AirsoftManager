<template>
  <div class="legal">
    <a href="#legal-content" class="legal-skip">Pular para o conteúdo</a>

    <main :aria-labelledby="`${id}-title`">

    <header class="legal-header">
      <RouterLink to="/" class="legal-back">← Voltar ao início</RouterLink>
      <h1 :id="`${id}-title`" class="legal-title">{{ title }}</h1>
      <p class="legal-meta">Atualizada em {{ LEGAL_UPDATED_AT }} · versão {{ LEGAL_VERSION }}</p>
      <nav class="legal-toc" aria-label="Neste documento">
        <ol>
          <li v-for="section in sections" :key="section.id"><a :href="`#${section.id}`">{{ section.title }}</a></li>
        </ol>
      </nav>
    </header>

    <div id="legal-content" class="legal-body">
      <section v-for="section in sections" :id="section.id" :key="section.id" :aria-labelledby="`${section.id}-h`">
        <h2 :id="`${section.id}-h`">{{ section.title }}</h2>
        <p v-for="(text, index) in section.paragraphs" :key="index">{{ text }}</p>
        <ul v-if="section.items">
          <li v-for="(item, index) in section.items" :key="index">{{ item }}</li>
        </ul>
      </section>
    </div>

    </main>

    <!-- fora do <main>: assim é o rodapé da página (landmark contentinfo) -->
    <footer class="legal-footer">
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

.legal-skip {
  position: absolute;
  left: -999px;
}

.legal-skip:focus {
  left: 1rem;
  top: 1rem;
  z-index: 10;
  padding: 0.5rem 0.75rem;
  background: var(--p-content-background);
  border: 2px solid var(--p-primary-color);
  border-radius: 0.5rem;
}

.legal-back {
  display: inline-block;
  margin-bottom: 1rem;
  color: var(--p-primary-color);
  text-underline-offset: 0.2em;
}

.legal-title {
  margin: 0 0 0.25rem;
  font-size: 1.75rem;
  line-height: 1.25;
  text-wrap: balance;
}

.legal-meta {
  margin: 0 0 1.25rem;
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
}

.legal-toc {
  padding: 1rem 1.25rem;
  background: var(--p-surface-50);
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.75rem;
}

.legal-toc ol {
  margin: 0;
  padding-left: 1.25rem;
  columns: 2;
  column-gap: 2rem;
}

.legal-toc a {
  color: var(--p-primary-color);
  text-underline-offset: 0.2em;
}

.legal-body section {
  margin-top: 2rem;
  scroll-margin-top: 1rem;
}

.legal-body h2 {
  margin: 0 0 0.5rem;
  font-size: 1.25rem;
  line-height: 1.3;
}

.legal-body p,
.legal-body ul {
  margin: 0 0 0.75rem;
  max-width: 68ch;
}

.legal-body ul {
  padding-left: 1.25rem;
}

.legal-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem;
  margin-top: 3rem;
  padding-top: 1rem;
  border-top: 1px solid var(--p-content-border-color);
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

@media (max-width: 640px) {
  .legal-toc ol {
    columns: 1;
  }
}
</style>
