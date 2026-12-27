import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core'
import {
  createSpeechSessionController,
  type SpeechConfig,
  type SpeechState,
} from '@opentiny/tiny-robot-core/sender/speech'
import { createSpeechEditorSession } from '@opentiny/tiny-robot-core/sender/editor'
import { SENDER_CONTEXT } from './context'
@Component({
  selector: 'tr-voice-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (speechState().isSupported) {
    <button
      type="button"
      class="tr-action-button tr-action-button-native"
      aria-label="Voice"
      [class.active]="speechState().isRecording"
      [disabled]="disabled() || context.isDisabled()"
      (click)="click()"
    >
      {{ speechState().isRecording ? 'Stop recording' : 'Voice' }}
    </button>
  }`,
})
export class TrVoiceButtonComponent {
  readonly speechConfig = input<SpeechConfig>()
  readonly autoInsert = input(true)
  readonly disabled = input(false)
  readonly onButtonClick = input<(recording: boolean, preventDefault: () => void) => void | Promise<void>>()
  readonly speechStart = output<void>()
  readonly speechInterim = output<string>()
  readonly speechFinal = output<string>()
  readonly speechEnd = output<string | undefined>()
  readonly speechError = output<Error>()
  readonly speechState = signal<SpeechState>({ isRecording: false, isSupported: false })
  readonly context = inject(SENDER_CONTEXT)
  private controller?: ReturnType<typeof createSpeechSessionController>
  constructor() {
    effect((onCleanup) => {
      const config = this.speechConfig()
      const session = createSpeechEditorSession()
      const controller = createSpeechSessionController(
        {
          ...config,
          onStart: () => this.speechStart.emit(),
          onInterim: (text) => this.speechInterim.emit(text),
          onFinal: (text) => {
            session.insert(this.context.editor() ?? undefined, text, {
              autoInsert: this.autoInsert(),
              customHandler: !!config?.customHandler,
            })
            this.speechFinal.emit(text)
          },
          onEnd: (text) => {
            this.context.editor()?.commands.focus('end')
            this.speechEnd.emit(text)
          },
          onError: (error) => {
            session.reset()
            this.speechError.emit(error)
          },
        },
        () => session.begin(this.context.editor() ?? undefined, this.speechConfig()?.autoReplace),
      )
      this.controller = controller
      const update = () => this.speechState.set({ ...controller.speechState })
      const unsubscribe = controller.subscribe(update)
      update()
      onCleanup(() => {
        unsubscribe()
        controller.dispose()
        if (this.controller === controller) this.controller = undefined
      })
    })
  }
  start() {
    this.controller?.start()
  }
  stop() {
    this.controller?.stop()
  }
  async click() {
    if (this.disabled() || this.context.isDisabled()) return
    let prevented = false
    await (this.onButtonClick() ?? this.speechConfig()?.onVoiceButtonClick)?.(this.speechState().isRecording, () => {
      prevented = true
    })
    if (prevented) return
    if (this.controller?.speechState.isRecording) this.stop()
    else this.start()
  }
}
