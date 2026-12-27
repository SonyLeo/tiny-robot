import type { EditorView } from '@tiptap/pm/view'
import type { SenderEditorMode } from './types'

export function normalizeSenderPasteText(text: string, mode: SenderEditorMode): string {
  const normalizedText = text.replace(/\r\n?/g, '\n')
  return mode === 'single' ? normalizedText.replace(/\n/g, ' ') : normalizedText
}

export function insertSenderPlainText(view: EditorView, text: string, mode: SenderEditorMode): void {
  view.dispatch(view.state.tr.insertText(normalizeSenderPasteText(text, mode)))
}

export function handleSenderPlainTextPaste(view: EditorView, event: ClipboardEvent, mode: SenderEditorMode): boolean {
  const text = event.clipboardData?.getData('text/plain')
  if (!text) return false
  insertSenderPlainText(view, text, mode)
  return true
}
