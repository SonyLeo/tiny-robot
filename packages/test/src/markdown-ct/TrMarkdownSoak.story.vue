<script setup lang="ts">
import { TrMarkdown } from '../../../components/src/markdown'

export interface MarkdownSoakInstance {
  active: boolean
  content: string
  generation?: number
  id: string
}

withDefaults(
  defineProps<{
    instances: MarkdownSoakInstance[]
    staticInstances?: MarkdownSoakInstance[]
  }>(),
  {
    staticInstances: () => [],
  },
)
</script>

<template>
  <div data-testid="markdown-soak-root">
    <section
      v-for="instance in instances"
      :key="`stream-${instance.id}-${instance.generation || 0}`"
      :data-instance-id="instance.id"
      data-render-kind="stream"
    >
      <TrMarkdown
        :content="instance.content"
        :streaming="{
          active: instance.active,
          enabled: true,
          mode: 'animated',
          preset: 'balanced',
          profile: { enabled: true, label: `soak-${instance.id}`, maxEvents: 64 },
          showCursor: false,
          showTail: true,
          smoothingChars: 32,
        }"
      />
    </section>

    <section
      v-for="instance in staticInstances"
      :key="`static-${instance.id}`"
      :data-instance-id="instance.id"
      data-render-kind="static"
    >
      <TrMarkdown :content="instance.content" />
    </section>
  </div>
</template>
