<script setup lang="ts">
// R6d diagnostic harness. Reproduce with:
// pnpm -F tiny-robot-test exec playwright test -c playwright-markdown-bubble-ct.config.ts --workers=1 --reporter=line src/markdown-ct/bubble-markdown-compat.spec.ts
// Current baseline: 1 passed, 3 failed. This composes the real Bubble renderer path without production overrides.
import { computed } from 'vue'
import TrBubble from '../../../components/src/bubble/Bubble.vue'
import TrBubbleProvider from '../../../components/src/bubble/BubbleProvider.vue'
import BubbleMarkdown from '../../../components/src/bubble/renderers/Markdown.vue'
import '../../../components/src/styles/components/bubble.less'
import '../../../components/src/markdown/styles/markdown.less'

const props = withDefaults(
  defineProps<{
    content?: string
    contentAttributes?: Record<string, unknown>
  }>(),
  {
    content: '',
    contentAttributes: () => ({}),
  },
)

const contentAttributes = computed(() => props.contentAttributes)
</script>

<template>
  <main class="bubble-markdown-ct" data-testid="bubble-markdown-ct">
    <TrBubbleProvider :content-attributes="contentAttributes">
      <TrBubble :content="content" role="assistant" :fallback-content-renderer="BubbleMarkdown" />
    </TrBubbleProvider>
  </main>
</template>

<style>
.bubble-markdown-ct {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  font-family: Arial, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
</style>
