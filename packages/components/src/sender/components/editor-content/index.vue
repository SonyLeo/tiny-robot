<script setup lang="ts">
import { inject, nextTick, ref, watch } from 'vue'
import { EditorContent as TiptapEditorContent } from '@tiptap/vue-3'
import { useMutationObserver, useResizeObserver } from '@vueuse/core'
import { useSenderContext } from '../../context'
import { SENDER_INTERNAL_CONTEXT_KEY } from '../../context/internal'

// editorRef 在模板中通过 ref="editorRef" 使用
const { editor, editorRef, mode } = useSenderContext()
const internalContext = inject(SENDER_INTERNAL_CONTEXT_KEY)
if (!internalContext) throw new Error('EditorContent must be used within Sender')
const { checkOverflow } = internalContext
const editorScrollRef = ref<HTMLElement | null>(null)
const inputPrefixRef = ref<HTMLElement | null>(null)
const placeholder = ref('')

const syncPlaceholder = () => {
  const element = editorScrollRef.value?.querySelector('.ProseMirror > p.is-editor-empty:first-child')
  placeholder.value = mode.value === 'multiple' ? (element?.getAttribute('data-placeholder') ?? '') : ''
}

useResizeObserver(inputPrefixRef, ([entry]) => {
  if (!entry) return

  editorScrollRef.value?.style.setProperty('--tr-sender-input-prefix-width', `${entry.contentRect.width}px`)
  editorScrollRef.value?.style.setProperty('--tr-sender-input-prefix-height', `${entry.contentRect.height}px`)
  checkOverflow()
})

useMutationObserver(editorScrollRef, syncPlaceholder, {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ['class', 'data-placeholder'],
})

watch([editor, mode], () => nextTick(syncPlaceholder), { immediate: true })
</script>

<template>
  <div ref="editorRef" class="tr-sender-editor-wrapper">
    <!-- 新增：滚动容器，用于控制高度和滚动 -->
    <div
      ref="editorScrollRef"
      :class="[
        'tr-sender-editor-scroll',
        { 'has-input-prefix': $slots['input-prefix'], 'is-multiple': mode === 'multiple' },
      ]"
    >
      <div v-if="$slots['input-prefix']" ref="inputPrefixRef" class="tr-sender-input-prefix">
        <slot name="input-prefix" />
      </div>
      <div v-if="mode === 'multiple' && placeholder" class="tr-sender-placeholder" aria-hidden="true">
        {{ placeholder }}
      </div>
      <TiptapEditorContent v-if="editor" :editor="editor" class="tr-sender-editor-content" />
    </div>
  </div>
</template>
