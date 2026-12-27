<script setup lang="ts">
import { computed } from 'vue'
import { createSpeechEditorSession } from '@opentiny/tiny-robot-core/sender/editor'
import { useSenderContext } from '../../sender/context'
import { useSpeechHandler } from './useSpeechHandler'
import ActionButton from '../action-button/index.vue'
import { IconVoice, IconRecordingWave } from '@opentiny/tiny-robot-svgs'
import type { VoiceButtonProps, VoiceButtonEmits } from './index.type'

const props = withDefaults(defineProps<VoiceButtonProps>(), {
  tooltipPlacement: 'top',
  autoInsert: true,
})

const emit = defineEmits<VoiceButtonEmits>()

// 从 Context 获取最小依赖：只需要 editor 和 disabled
const { editor, disabled: contextDisabled } = useSenderContext()
const isDisabled = computed(() => props.disabled || contextDisabled.value)
const speechSession = createSpeechEditorSession()
const beginSession = () => speechSession.begin(editor.value, props.speechConfig?.autoReplace ?? false)

// 语音配置 - 使用普通对象而不是 computed，避免每次都创建新对象
const customHandler = props.speechConfig?.customHandler
const speechOptions = {
  ...props.speechConfig,
  onStart: () => {
    emit('speech-start')
  },
  onInterim: (transcript: string) => {
    emit('speech-interim', transcript)
  },
  onFinal: (transcript: string) => {
    speechSession.insert(editor.value, transcript, {
      autoInsert: props.autoInsert,
      customHandler: Boolean(customHandler),
    })
    emit('speech-final', transcript)
  },
  onEnd: (transcript?: string) => {
    // 结束后聚焦编辑器，确保光标可见
    if (editor.value) {
      editor.value.commands.focus('end')
    }
    emit('speech-end', transcript)
  },
  onError: (error: Error) => {
    speechSession.reset()
    emit('speech-error', error)
  },
}

// 使用语音 Hook
const { speechState, start, stop } = useSpeechHandler(speechOptions, beginSession)

// 处理点击
const handleClick = async () => {
  if (isDisabled.value) return
  // 拦截器支持
  if (props.onButtonClick) {
    let prevented = false
    await props.onButtonClick(speechState.isRecording, () => {
      prevented = true
    })
    if (prevented) return
  }
  if (speechState.isRecording) {
    stop()
  } else {
    start()
  }
}

// 图标组件
const VoiceIcon = computed(() => props.icon ?? IconVoice)

// 录音中的图标
const RecordingIcon = computed(() => props.recordingIcon ?? IconRecordingWave)

// 暴露方法
defineExpose({
  start,
  stop,
  speechState,
})
</script>

<template>
  <!-- 仅在浏览器支持时显示 -->
  <ActionButton
    v-if="speechState.isSupported"
    :icon="VoiceIcon"
    :disabled="isDisabled"
    :size="size"
    :tooltip="tooltip"
    :tooltip-placement="tooltipPlacement"
    :class="{ 'is-recording': speechState.isRecording }"
    @click="handleClick"
  >
    <template v-if="$slots.icon" #icon>
      <slot name="icon" :is-recording="speechState.isRecording" />
    </template>
    <template v-else-if="speechState.isRecording" #icon>
      <component :is="RecordingIcon" />
    </template>
  </ActionButton>
  <!-- 自定义录音 UI (插槽) -->
  <slot name="recording-overlay" :is-recording="speechState.isRecording" :stop="stop" />
</template>

<style lang="less" scoped>
:deep(.tr-voice-button-wave) {
  display: block;
  width: 140px;
  height: 18px;
}

:deep(.is-recording) {
  opacity: 0.8;
}
</style>
