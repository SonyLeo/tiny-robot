<script setup lang="ts">
import { useSenderContext } from '../../context'
import { useSlotScope } from '../../composables/useSlotScope'
import type { SenderSlotScope } from '../../types/slots'
import type { Editor } from '@tiptap/vue-3'
import EditorContent from '../editor-content/index.vue'
import Footer from '../footer/index.vue'
import SenderHeader from './SenderHeader.vue'

const { editor } = useSenderContext()
const slotScope = useSlotScope()

defineSlots<{
  header?: () => unknown
  prefix?: () => unknown
  'input-prefix'?: () => unknown
  content?: (props: { editor: Editor | undefined }) => unknown
  'actions-inline'?: (scope: SenderSlotScope) => unknown
  footer?: (scope: SenderSlotScope) => unknown
  'footer-right'?: (scope: SenderSlotScope) => unknown
}>()
</script>

<template>
  <div class="tr-sender-multi-layout">
    <!-- Header 插槽 -->
    <SenderHeader>
      <slot name="header" />
    </SenderHeader>

    <!-- 主输入行 -->
    <div class="tr-sender-main">
      <!-- Prefix 插槽 -->
      <div v-if="$slots.prefix" class="tr-sender-prefix">
        <slot name="prefix" />
      </div>

      <!-- 编辑器内容 -->
      <div class="tr-sender-content">
        <slot name="content" :editor="editor">
          <EditorContent>
            <template v-if="$slots['input-prefix']" #input-prefix>
              <slot name="input-prefix" />
            </template>
          </EditorContent>
        </slot>
      </div>
    </div>

    <!-- 底部区域 -->
    <Footer>
      <template #footer>
        <slot name="footer" v-bind="slotScope" />
      </template>
      <template #footer-right="slotProps">
        <slot name="actions-inline" v-bind="slotProps" />
        <slot name="footer-right" v-bind="slotProps" />
      </template>
    </Footer>
  </div>
</template>
