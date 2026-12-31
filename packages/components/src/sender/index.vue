<script setup lang="ts">
import '@opentiny/tiny-robot-styles/sender.css'
import { SenderProps, SenderEmits, SenderSlots } from './index.type'
import { useSenderCore } from './composables/useSenderCore'
import SenderAdaptiveLayout from './components/layouts/SenderAdaptiveLayout.vue'

const props = withDefaults(defineProps<SenderProps>(), {
  placeholder: '请输入内容...',
  valueFormat: 'text',
  mode: 'single',
  size: 'normal',
  submitType: 'enter',
  enterkeyhint: 'send',
  hasExternalContent: false,
  alwaysShowSubmit: false,
  extensions: () => [],
  autoSize: () => ({ minRows: 1, maxRows: 5 }),
})

export type SenderPropsWithDefaults = typeof props

const emit = defineEmits<SenderEmits>()
defineSlots<SenderSlots>()

const { context, expose } = useSenderCore(props, emit)

defineExpose(expose)
</script>

<template>
  <div
    :class="[
      'tr-sender',
      `tr-sender--${context.mode.value}`,
      `tr-sender--${context.size.value}`,
      {
        'is-auto-switching': context.isAutoSwitching.value,
        'is-disabled': context.disabled.value,
      },
    ]"
  >
    <!-- 布局分发 -->
    <SenderAdaptiveLayout>
      <!-- 透传所有插槽 -->
      <template v-if="$slots.header" #header>
        <slot name="header" />
      </template>
      <template v-if="$slots.prefix" #prefix>
        <slot name="prefix" />
      </template>
      <template v-if="$slots['input-prefix']" #input-prefix>
        <slot name="input-prefix" />
      </template>
      <template v-if="$slots.content" #content="slotProps">
        <slot name="content" v-bind="slotProps" />
      </template>
      <template v-if="$slots.footer" #footer="slotProps">
        <slot name="footer" v-bind="slotProps" />
      </template>
      <template v-if="$slots['actions-inline']" #actions-inline="slotProps">
        <slot name="actions-inline" v-bind="slotProps" />
      </template>
      <template v-if="$slots['footer-right']" #footer-right="slotProps">
        <slot name="footer-right" v-bind="slotProps" />
      </template>
    </SenderAdaptiveLayout>
  </div>
</template>
