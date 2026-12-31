<script setup lang="ts">
import { ref, watch, toRaw } from 'vue'
import { IconAssociate } from '@opentiny/tiny-robot-svgs'
import { processHighlights } from './utils/highlight'
import type { SenderSuggestionItem } from './types'

/**
 * 建议列表组件 Props
 */
export interface Props {
  /**
   * 是否显示
   */
  show: boolean

  /**
   * 建议项列表
   */
  suggestions: SenderSuggestionItem[]

  /**
   * 弹窗样式
   */
  popupStyle: Record<string, string | number>

  /**
   * 键盘选中的索引
   */
  activeKeyboardIndex: number

  /**
   * 鼠标悬停的索引
   */
  activeMouseIndex: number

  /**
   * 用户输入的文本
   */
  inputValue: string

  /**
   * 选择回调函数
   */
  onSelect?: (item: SenderSuggestionItem) => void

  /**
   * 鼠标进入回调函数
   */
  onMouseEnter?: (index: number) => void

  /**
   * 鼠标离开回调函数
   */
  onMouseLeave?: () => void
}

const props = defineProps<Props>()

const suggestionsListRef = ref<HTMLElement | null>(null)

/**
 * 检查项是否高亮
 */
const isItemHighlighted = (index: number): boolean => {
  return index === props.activeKeyboardIndex || index === props.activeMouseIndex
}

/**
 * 处理项鼠标进入
 */
const handleItemHover = (index: number) => {
  props.onMouseEnter?.(index)
}

/**
 * 处理项鼠标离开
 */
const handleItemLeave = () => {
  props.onMouseLeave?.()
}

/**
 * 处理项选择
 */
const handleSelect = (index: number) => {
  const item = props.suggestions[index]
  if (item) {
    props.onSelect?.(toRaw(item))
  }
}

/**
 * 监听键盘选中索引变化，自动滚动到视图
 */
watch(
  () => props.activeKeyboardIndex,
  (newIndex) => {
    if (newIndex !== -1 && suggestionsListRef.value) {
      const itemElement = suggestionsListRef.value.children[newIndex] as HTMLElement | undefined
      if (itemElement) {
        itemElement.scrollIntoView({ block: 'nearest' })
      }
    }
  },
)
</script>

<template>
  <Transition name="suggestion-slide-up">
    <div
      v-if="props.show && props.suggestions.length"
      ref="suggestionsListRef"
      class="suggestion-list tr-sender-suggestion-list"
      :style="props.popupStyle"
    >
      <div
        v-for="(item, index) in props.suggestions"
        :key="index"
        class="suggestion-list__item"
        :class="{ highlighted: isItemHighlighted(index) }"
        @mouseenter="handleItemHover(index)"
        @mouseleave="handleItemLeave"
        @click="handleSelect(index)"
      >
        <IconAssociate class="suggestion-list__icon" />
        <span class="suggestion-list__text">
          <span
            v-for="(part, partIndex) in processHighlights(item, props.inputValue)"
            :key="partIndex"
            :class="{
              'suggestion-list__text--match': part.isMatch,
              'suggestion-list__text--normal': !part.isMatch,
            }"
            >{{ part.text }}</span
          >
        </span>
      </div>
    </div>
  </Transition>
</template>
