import { InjectionToken, type Signal } from '@angular/core'
import type { Editor } from '@tiptap/core'
export interface SenderActionConfig {
  disabled?: boolean
  tooltip?: string
  tooltipPlacement?: string
}
export interface SenderActionContext {
  editor: Signal<Editor | null>
  isDisabled: Signal<boolean>
  loading: Signal<boolean>
  canSubmit: Signal<boolean>
  hasContent: Signal<boolean>
  hasEditorContent: Signal<boolean>
  characterCount: Signal<number>
  maxLength: Signal<number | undefined>
  clearable: Signal<boolean>
  showWordLimit: Signal<boolean>
  alwaysShowSubmit: Signal<boolean>
  stopText: Signal<string | undefined>
  defaultActions: Signal<{ submit?: SenderActionConfig; clear?: SenderActionConfig } | undefined>
  submitDisabled: Signal<boolean>
  submit(): boolean
  clear(): void
  cancel(): void
  registerContent(source: string, payload: unknown | (() => unknown)): () => void
  notifyContent(): void
}
export const SENDER_CONTEXT = new InjectionToken<SenderActionContext>('Sender context')
