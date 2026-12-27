import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import {
  createSpeechSessionController,
  type SpeechConfig,
  type SpeechState,
} from '@opentiny/tiny-robot-core/sender/speech'
import { createSpeechEditorSession } from '@opentiny/tiny-robot-core/sender/editor'
import { useIsomorphicLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { useSenderContext } from './context'
import { ActionButton } from './actions'
export interface VoiceButtonHandle {
  start(): void
  stop(): void
  speechState: SpeechState
}
export interface VoiceButtonProps {
  speechConfig?: SpeechConfig
  autoInsert?: boolean
  disabled?: boolean
  onButtonClick?: (recording: boolean, preventDefault: () => void) => void | Promise<void>
  onSpeechStart?: () => void
  onSpeechInterim?: (text: string) => void
  onSpeechFinal?: (text: string) => void
  onSpeechEnd?: (text?: string) => void
  onSpeechError?: (error: Error) => void
}
export const VoiceButton = forwardRef<VoiceButtonHandle, VoiceButtonProps>(function VoiceButton(props, ref) {
  const context = useSenderContext()
  const latest = useRef({ props, context })
  useIsomorphicLayoutEffect(() => {
    latest.current = { props, context }
  }, [props, context])
  const controller = useRef<ReturnType<typeof createSpeechSessionController>>()
  const [state, setState] = useState<SpeechState>({ isRecording: false, isSupported: false })
  useEffect(() => {
    const session = createSpeechEditorSession()
    const config = latest.current.props.speechConfig
    const current = createSpeechSessionController(
      {
        ...config,
        onStart: () => latest.current.props.onSpeechStart?.(),
        onInterim: (text) => latest.current.props.onSpeechInterim?.(text),
        onFinal: (text) => {
          const { props, context } = latest.current
          session.insert(context.editor ?? undefined, text, {
            autoInsert: props.autoInsert ?? true,
            customHandler: !!config?.customHandler,
          })
          props.onSpeechFinal?.(text)
        },
        onEnd: (text) => {
          latest.current.context.editor?.commands.focus('end')
          latest.current.props.onSpeechEnd?.(text)
        },
        onError: (error) => {
          session.reset()
          latest.current.props.onSpeechError?.(error)
        },
      },
      () => session.begin(latest.current.context.editor ?? undefined, latest.current.props.speechConfig?.autoReplace),
    )
    controller.current = current
    const update = () => setState({ ...current.speechState })
    const unsubscribe = current.subscribe(update)
    update()
    return () => {
      unsubscribe()
      current.dispose()
      controller.current = undefined
    }
  }, [
    props.speechConfig?.customHandler,
    props.speechConfig?.lang,
    props.speechConfig?.continuous,
    props.speechConfig?.interimResults,
  ])
  useImperativeHandle(
    ref,
    () => ({ start: () => controller.current?.start(), stop: () => controller.current?.stop(), speechState: state }),
    [state],
  )
  const click = async () => {
    if (props.disabled || context.disabled) return
    let prevented = false
    await (props.onButtonClick ?? props.speechConfig?.onVoiceButtonClick)?.(state.isRecording, () => {
      prevented = true
    })
    if (prevented) return
    if (controller.current?.speechState.isRecording) controller.current.stop()
    else controller.current?.start()
  }
  return state.isSupported ? (
    <ActionButton
      aria-label="Voice"
      active={state.isRecording}
      disabled={props.disabled || context.disabled}
      onClick={click}
    >
      {state.isRecording ? 'Stop recording' : 'Voice'}
    </ActionButton>
  ) : null
})
export const TrVoiceButton = VoiceButton
