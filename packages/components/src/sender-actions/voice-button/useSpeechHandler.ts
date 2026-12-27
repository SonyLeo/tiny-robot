import { onUnmounted, reactive } from 'vue'
import { createSpeechSessionController } from '@opentiny/tiny-robot-core/sender/speech'
import type { SpeechHandlerResult, SpeechHookOptions, SpeechState } from './speech.types'

export function useSpeechHandler(options: SpeechHookOptions, onSessionStart?: () => void): SpeechHandlerResult {
  const state = reactive<SpeechState>({ isRecording: false, isSupported: false, error: undefined })
  const controller = createSpeechSessionController(options, onSessionStart, state)
  onUnmounted(controller.dispose)
  return { speechState: state, start: controller.start, stop: controller.stop }
}
