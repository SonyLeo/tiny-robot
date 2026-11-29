<script setup lang="ts">
import { TrMarkdown } from '../../../components/src/markdown'

export interface MarkdownLifecycleInstance {
  active: boolean
  content: string
  id: string
}

defineProps<{
  instances: MarkdownLifecycleInstance[]
}>()
</script>

<template>
  <div data-testid="markdown-lifecycle-root">
    <section v-for="instance in instances" :key="instance.id" :data-instance-id="instance.id">
      <TrMarkdown
        :content="instance.content"
        :streaming="{
          active: instance.active,
          enabled: true,
          mode: 'animated',
          preset: 'balanced',
          profile: { enabled: true, label: `lifecycle-${instance.id}`, maxEvents: 32 },
          showCursor: false,
          showTail: true,
          smoothingChars: 32,
        }"
      />
    </section>
  </div>
</template>
