import { onUnmounted, reactive, toRaw } from 'vue'
import { createSpeechSessionController } from '@opentiny/tiny-robot-core/sender/speech'
import { WebSpeechHandler } from './webSpeechHandler'
import type { SpeechHandlerResult, SpeechHookOptions, SpeechState } from './speech.types'

export function useSpeechHandler(options: SpeechHookOptions, onSessionStart?: () => void): SpeechHandlerResult {
  const suppliedHandler = options.customHandler
  const customHandler =
    suppliedHandler instanceof WebSpeechHandler &&
    suppliedHandler.start === WebSpeechHandler.prototype.start &&
    suppliedHandler.stop === WebSpeechHandler.prototype.stop
      ? toRaw(suppliedHandler)
      : suppliedHandler
  const state = reactive<SpeechState>({ isRecording: false, isSupported: false, error: undefined })
  const controller = createSpeechSessionController({ ...options, customHandler }, onSessionStart, state)
  onUnmounted(controller.dispose)
  return { speechState: state, start: controller.start, stop: controller.stop }
}
