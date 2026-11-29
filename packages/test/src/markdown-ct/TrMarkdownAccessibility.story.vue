<script setup lang="ts">
import ThemeProvider from '../../../components/src/theme-provider/index.vue'
import TrMarkdown from '../../../components/src/markdown/TrMarkdown.vue'
import type { TrMarkdownProps } from '../../../components/src/markdown/index.type'
import '../../../components/src/markdown/styles/markdown.less'

withDefaults(
  defineProps<{
    citations?: TrMarkdownProps['citations']
    colorMode?: 'light' | 'dark'
    content?: string
    features?: TrMarkdownProps['features']
  }>(),
  {
    citations: () => [],
    colorMode: 'light',
    content: '',
  },
)
</script>

<template>
  <ThemeProvider :color-mode="colorMode" target-element="html">
    <div class="tr-markdown-accessibility-surface">
      <TrMarkdown :citations="citations" :content="content" :features="features" />
    </div>
  </ThemeProvider>
</template>

<style>
.tr-markdown-accessibility-surface {
  padding: 16px;
  background: var(--tr-container-bg-default);
  color: var(--tr-text-primary);
}
</style>
