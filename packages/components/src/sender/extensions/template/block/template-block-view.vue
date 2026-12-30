<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, NodeViewContent } from '@tiptap/vue-3'
import { ZERO_WIDTH_CHAR } from '../utils'

interface NodeAttrs {
  id: string
  content: string
  [key: string]: unknown
}

interface Props {
  node: {
    attrs: NodeAttrs
    textContent?: string
    [key: string]: unknown
  }
}

const props = defineProps<Props>()

// 判断内容是否为空（用于动态设置样式）
const isEmpty = computed(() => {
  const content = props.node.textContent || ''
  // 排除零宽字符
  return content.length === 0 || content === ZERO_WIDTH_CHAR
})
</script>

<template>
  <NodeViewWrapper
    as="span"
    class="template-block"
    :class="{ 'is-empty': isEmpty }"
    :data-id="node.attrs.id"
    data-testid="sender-template-field"
  >
    <span contenteditable="false" class="template-block__prefix">&nbsp;</span>
    <NodeViewContent as="span" class="template-block__content" data-testid="sender-template-field-content" />
    <span contenteditable="false" class="template-block__suffix">&nbsp;</span>
  </NodeViewWrapper>
</template>
