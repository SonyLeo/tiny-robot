<script setup lang="ts">
import { TrMarkdown } from '../../../components/src/markdown'
import type { TrMarkdownProps } from '../../../components/src/markdown'

defineProps<Pick<TrMarkdownProps, 'content' | 'features'>>()
</script>

<template>
  <div>
    <TrMarkdown :content="content" :features="features" />
    <input data-testid="external-editor" aria-label="External editor" />
  </div>
</template>
