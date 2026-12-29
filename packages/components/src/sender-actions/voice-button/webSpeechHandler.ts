import { markRaw } from 'vue'
import { WebSpeechHandler as CoreWebSpeechHandler } from '@opentiny/tiny-robot-core/sender/speech'
import type { SpeechConfig } from './speech.types'

export class WebSpeechHandler extends CoreWebSpeechHandler {
  constructor(options: SpeechConfig) {
    super(options)
    markRaw(this)
  }
}
