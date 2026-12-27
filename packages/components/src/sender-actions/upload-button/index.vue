<script setup lang="ts">
import { computed, watch, toRefs } from 'vue'
import { useFileDialog } from '@vueuse/core'
import { useSenderContext } from '../../sender/context'
import type { UploadButtonProps, UploadButtonEmits } from './index.type'
import ActionButton from '../action-button/index.vue'
import { IconImageUpload } from '@opentiny/tiny-robot-svgs'
import { validateUploadFiles } from '@opentiny/tiny-robot-core/attachments'

const props = withDefaults(defineProps<UploadButtonProps>(), {
  accept: '*',
  multiple: true,
  reset: true,
  tooltipPlacement: 'top',
})

const emit = defineEmits<UploadButtonEmits>()

const { accept, multiple, reset } = toRefs(props)

// 从 context 获取 disabled 状态
const { disabled: contextDisabled } = useSenderContext()

const isDisabled = computed(() => props.disabled || contextDisabled.value)

// 使用 vueuse 的 useFileDialog
const { open, files } = useFileDialog({
  accept,
  multiple,
  reset,
})

// 处理文件选择
watch(files, (selectedFiles) => {
  if (!selectedFiles || selectedFiles.length === 0) return

  const fileList = Array.from(selectedFiles)

  const failure = validateUploadFiles(fileList, props)
  if (failure) {
    if (failure.files) emit('error', failure.error, failure.files)
    else emit('error', failure.error)
    return
  }

  // 触发选择事件
  emit('select', fileList)
})

// 处理按钮点击
const handleClick = () => {
  if (isDisabled.value) return
  open()
}

// 暴露方法
defineExpose({
  open,
})
</script>

<template>
  <ActionButton
    :icon="icon ?? IconImageUpload"
    :disabled="isDisabled"
    :size="size"
    :tooltip="tooltip"
    :tooltip-placement="tooltipPlacement"
    @click="handleClick"
  />
</template>
