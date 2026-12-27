import { createContext, useContext } from 'react'
import type { Editor } from '@tiptap/core'

export interface SenderActionConfig {
  disabled?: boolean
  tooltip?: string
  tooltipPlacement?: string
}
export interface SenderContextValue {
  editor: Editor | null
  disabled: boolean
  loading: boolean
  canSubmit: boolean
  hasContent: boolean
  hasEditorContent: boolean
  characterCount: number
  maxLength?: number
  clearable: boolean
  showWordLimit: boolean
  alwaysShowSubmit: boolean
  stopText?: string
  defaultActions?: { submit?: SenderActionConfig; clear?: SenderActionConfig }
  submit(): boolean
  clear(): void
  cancel(): void
  registerContent(source: string, payload: unknown | (() => unknown)): () => void
  notifyContent(): void
}
export const SenderContext = createContext<SenderContextValue | null>(null)
export function useSenderContext(): SenderContextValue {
  const context = useContext(SenderContext)
  if (!context) throw new Error('Sender action requires a Sender ancestor')
  return context
}
export function useSenderContentRegistration() {
  return useContext(SenderContext)?.registerContent
}
