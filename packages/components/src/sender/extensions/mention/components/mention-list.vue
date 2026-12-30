<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { isKey, isAnyKey } from '../../utils'
import type { MentionItem } from '../types'

interface Props {
  items: MentionItem[]
  command: (props: { id?: string; label: string; value?: string }) => void
}

const props = defineProps<Props>()

// 内部管理选中索引
const selectedIndex = ref(0)

const listRef = ref<HTMLElement | null>(null)

// 监听提及项列表变化，重置索引
watch(
  () => props.items,
  () => {
    selectedIndex.value = 0
  },
)

// 键盘导航处理（暴露给插件调用）
function onKeyDown({ event }: { event: KeyboardEvent }): boolean {
  if (isKey(event, 'ARROW_UP')) {
    selectedIndex.value = Math.max(0, selectedIndex.value - 1)
    scrollToSelected()
    return true
  }

  if (isKey(event, 'ARROW_DOWN')) {
    selectedIndex.value = Math.min(props.items.length - 1, selectedIndex.value + 1)
    scrollToSelected()
    return true
  }

  if (isAnyKey(event, ['ENTER', 'TAB'])) {
    selectItem(selectedIndex.value)
    return true
  }

  return false
}

// 滚动到选中项
function scrollToSelected() {
  nextTick(() => {
    const selectedElement = listRef.value?.querySelector('.mention-item.is-selected')
    if (selectedElement) {
      selectedElement.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      })
    }
  })
}

// 选择提及项
function selectItem(index: number) {
  const item = props.items[index]
  if (item) {
    props.command({
      id: item.id,
      label: item.label,
      value: item.value,
    })
  }
}

// 鼠标悬停更新索引
function onHover(index: number) {
  selectedIndex.value = index
}

// 暴露方法给插件
defineExpose({
  onKeyDown,
})
</script>

<template>
  <div ref="listRef" class="mention-list tr-sender-mention-list">
    <!-- 提及项列表 -->
    <button
      v-for="(item, index) in items"
      :key="item.id"
      type="button"
      :class="['mention-item', { 'is-selected': index === selectedIndex }]"
      @mousedown.prevent="selectItem(index)"
      @mouseenter="onHover(index)"
    >
      <span v-if="item.icon" class="mention-icon">{{ item.icon }}</span>
      <span class="mention-label">{{ item.label }}</span>
    </button>

    <!-- 空状态 -->
    <div v-if="items.length === 0" class="mention-empty">
      <span>未找到匹配的提及项</span>
    </div>
  </div>
</template>
