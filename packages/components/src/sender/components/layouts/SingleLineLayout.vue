<script setup lang="ts">
import { useSenderContext } from '../../context'
import { useSlotScope } from '../../composables/useSlotScope'
import type { SenderSlotScope } from '../../types/slots'
import type { Editor } from '@tiptap/vue-3'
import EditorContent from '../editor-content/index.vue'
import SenderHeader from './SenderHeader.vue'
import { DefaultActionButtons, WordCounter } from '../../../sender-actions/index'

const { editor, hasContent, loading, showWordLimit, maxLength } = useSenderContext()
const slotScope = useSlotScope()

defineSlots<{
  header?: () => unknown
  prefix?: () => unknown
  content?: (props: { editor: Editor | undefined }) => unknown
  'actions-inline'?: (scope: SenderSlotScope) => unknown
}>()
</script>

<template>
  <div class="tr-sender-single-layout">
    <!-- Header 插槽 -->
    <SenderHeader>
      <slot name="header" />
    </SenderHeader>

    <!-- 输入区域容器 -->
    <div class="tr-sender-container">
      <!-- 主输入区（前缀 + 内容） -->
      <div class="tr-sender-main">
        <!-- Prefix 插槽 -->
        <div v-if="$slots.prefix" class="tr-sender-prefix">
          <slot name="prefix" />
        </div>

        <!-- 编辑器内容 -->
        <div class="tr-sender-content">
          <slot name="content" :editor="editor">
            <EditorContent />
          </slot>
        </div>
      </div>

      <!-- 单行模式操作按钮 -->
      <div :class="['tr-sender-actions-inline', { 'has-content': hasContent || loading }]">
        <WordCounter v-if="showWordLimit && maxLength" />
        <DefaultActionButtons>
          <template v-if="$slots['actions-inline']" #prepend>
            <slot name="actions-inline" v-bind="slotScope" />
          </template>
        </DefaultActionButtons>
      </div>
    </div>
  </div>
</template>
