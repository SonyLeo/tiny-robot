import { useId, useState, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import {
  getSenderClearButtonState,
  getSenderDefaultActionsState,
  getSenderSubmitButtonState,
  shouldShowSenderWordCounter,
} from '@opentiny/tiny-robot-core/sender'
import { useSenderContext } from './context'
import { validateUploadFiles } from '@opentiny/tiny-robot-core/attachments'

export interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
  size?: number | string
  tooltip?: string
  icon?: ReactNode
}
export function ActionButton({ active, size, tooltip, icon, children, className, style, ...props }: ActionButtonProps) {
  const id = useId()
  const [hover, setHover] = useState(false)
  const dimension =
    size === 'normal' ? '32px' : size === 'small' ? '28px' : typeof size === 'number' ? `${size}px` : size
  return (
    <>
      <button
        {...props}
        type={props.type ?? 'button'}
        className={['tr-action-button', 'tr-action-button-native', active && 'active', className]
          .filter(Boolean)
          .join(' ')}
        style={{ ...style, ...(dimension ? ({ '--tr-action-button-size': dimension } as CSSProperties) : {}) }}
        aria-describedby={tooltip ? id : undefined}
        onMouseEnter={(event) => {
          setHover(true)
          props.onMouseEnter?.(event)
        }}
        onMouseLeave={(event) => {
          setHover(false)
          props.onMouseLeave?.(event)
        }}
        onFocus={(event) => {
          setHover(true)
          props.onFocus?.(event)
        }}
        onBlur={(event) => {
          setHover(false)
          props.onBlur?.(event)
        }}
      >
        {children ?? icon}
      </button>
      {tooltip && hover && (
        <span id={id} role="tooltip">
          {tooltip}
        </span>
      )}
    </>
  )
}
export function SubmitButton() {
  const context = useSenderContext()
  const [hover, setHover] = useState(false)
  const id = useId()
  const state = getSenderSubmitButtonState({
    submitDisabled: !!context.defaultActions?.submit?.disabled,
    canSubmit: context.canSubmit,
    loading: context.loading,
  })
  const tooltip = !context.loading && context.defaultActions?.submit?.tooltip
  return (
    <>
      <button
        type="button"
        className="tr-sender-submit-button tr-action-button-native"
        aria-label={context.loading ? 'Cancel' : 'Submit'}
        aria-describedby={tooltip ? id : undefined}
        disabled={state.isDisabled}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        onClick={() => (state.action === 'cancel' ? context.cancel() : state.action === 'submit' && context.submit())}
      >
        {context.loading ? context.stopText || 'Cancel' : 'Submit'}
      </button>
      {tooltip && hover && (
        <span id={id} role="tooltip">
          {tooltip}
        </span>
      )}
    </>
  )
}
export function ClearButton() {
  const context = useSenderContext()
  const state = getSenderClearButtonState({
    clearable: context.clearable,
    hasEditorContent: context.hasEditorContent,
    loading: context.loading,
    clearDisabled: !!context.defaultActions?.clear?.disabled,
  })
  return state.show ? (
    <ActionButton
      aria-label="Clear"
      disabled={context.disabled || state.isDisabled}
      tooltip={context.defaultActions?.clear?.tooltip}
      onClick={context.clear}
    >
      Clear
    </ActionButton>
  ) : null
}
export function WordCounter() {
  const context = useSenderContext()
  if (!shouldShowSenderWordCounter(context)) return null
  return (
    <span className="tr-sender-word-counter">
      <span className={context.maxLength && context.characterCount > context.maxLength ? 'is-over-limit' : undefined}>
        {context.characterCount}
      </span>
      /{context.maxLength}
    </span>
  )
}
export function DefaultActionButtons({ prepend }: { prepend?: ReactNode }) {
  const context = useSenderContext()
  const clear = getSenderClearButtonState({
    clearable: context.clearable,
    hasEditorContent: context.hasEditorContent,
    loading: context.loading,
    clearDisabled: !!context.defaultActions?.clear?.disabled,
  })
  const state = getSenderDefaultActionsState({
    hasContent: context.hasContent,
    loading: context.loading,
    alwaysShowSubmit: context.alwaysShowSubmit,
    hasPrependActions: !!prepend,
    showClearButton: clear.show,
  })
  if (!state.showDefaultActions) return null
  return (
    <div className="tr-default-action-buttons">
      {state.showActionGroup && (
        <div className="tr-action-buttons-group">
          {prepend}
          <ClearButton />
        </div>
      )}
      {state.showSubmitButton && <SubmitButton />}
    </div>
  )
}
export interface UploadButtonProps extends Omit<ActionButtonProps, 'onError' | 'onSelect'> {
  accept?: string
  multiple?: boolean
  reset?: boolean
  maxCount?: number
  maxSize?: number
  onSelect?: (files: File[]) => void
  onError?: (error: Error, files?: File[]) => void
}
export function UploadButton({
  accept = '*',
  multiple = true,
  reset = true,
  maxCount,
  maxSize,
  onSelect,
  onError,
  disabled,
  children,
  ...props
}: UploadButtonProps) {
  const context = useSenderContext()
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <ActionButton
        {...props}
        aria-label={props['aria-label'] ?? 'Upload'}
        disabled={disabled || context.disabled}
        onClick={() => input.current?.click()}
      >
        {children ?? 'Upload'}
      </ActionButton>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        disabled={disabled || context.disabled}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          if (reset) event.target.value = ''
          if (!files.length) return
          const failure = validateUploadFiles(files, { maxCount, maxSize })
          if (failure) {
            onError?.(failure.error, failure.files)
            return
          }
          onSelect?.(files)
        }}
      />
    </>
  )
}
export const TrActionButton = ActionButton
export const TrSubmitButton = SubmitButton
export const TrClearButton = ClearButton
export const TrWordCounter = WordCounter
export const TrDefaultActionButtons = DefaultActionButtons
export const TrUploadButton = UploadButton
