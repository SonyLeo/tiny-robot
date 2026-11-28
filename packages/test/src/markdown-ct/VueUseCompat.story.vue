<script setup lang="ts">
import { computed, provide, ref } from 'vue'
import SuggestionPills from '../../../components/src/suggestion-pills/index.vue'
import SuggestionPillButton from '../../../components/src/suggestion-pills/components/PillButton.vue'
import UploadButton from '../../../components/src/sender-actions/upload-button/index.vue'
import { SENDER_CONTEXT_KEY } from '../../../components/src/sender/types/context'
import type { SenderContext } from '../../../components/src/sender/types/context'

const props = withDefaults(
  defineProps<{
    accept?: string
    multiple?: boolean
    reset?: boolean
    autoScrollOn?: 'mouseenter' | 'click'
    items?: string[]
    disabled?: boolean
  }>(),
  {
    accept: 'image/*',
    multiple: true,
    reset: true,
    autoScrollOn: undefined,
    items: () => ['one', 'two'],
    disabled: false,
  },
)

provide(SENDER_CONTEXT_KEY, { disabled: ref(false) } as SenderContext)

const items = computed(() => props.items)

const uploadRef = ref<InstanceType<typeof UploadButton> | null>(null)
const openWithOverride = () => {
  uploadRef.value?.open({ accept: 'text/plain', multiple: false, reset: false })
}
const openWithProps = () => uploadRef.value?.open()
</script>

<template>
  <section>
    <UploadButton ref="uploadRef" :accept="accept" :multiple="multiple" :reset="reset" :disabled="disabled" />
    <button data-testid="open-with-props" type="button" @click="openWithProps">Open with props</button>
    <button data-testid="open-with-override" type="button" @click="openWithOverride">Open with override</button>
    <SuggestionPills :auto-scroll-on="autoScrollOn">
      <SuggestionPillButton v-for="item in items" :key="item" :item="{ text: item }" />
    </SuggestionPills>
  </section>
</template>
