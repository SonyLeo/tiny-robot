import type { EditorView } from '@tiptap/pm/view'
import { closeHistory } from '@tiptap/pm/history'
import { Fragment, Slice } from '@tiptap/pm/model'
import type { SenderEditorMode } from './types'

export function normalizeSenderPasteText(text: string, mode: SenderEditorMode): string {
  const normalizedText = text.replace(/\r\n?/g, '\n')
  return mode === 'single' ? normalizedText.replace(/\n/g, ' ') : normalizedText
}

export function insertSenderPlainText(view: EditorView, text: string, mode: SenderEditorMode): void {
  const processedText = normalizeSenderPasteText(text, mode)
  const { state } = view
  const { tr, selection } = state
  const insideTemplate =
    selection.$from.sameParent(selection.$to) && selection.$from.parent.type.name === 'templateBlock'
  if (processedText.includes('\n') && !insideTemplate) {
    const paragraphs = processedText
      .split('\n')
      .map((line) => state.schema.nodes.paragraph.create(null, line ? state.schema.text(line) : null))
    closeHistory(tr).replaceSelection(new Slice(Fragment.fromArray(paragraphs), 1, 1))
  } else {
    if (processedText.includes('\n')) closeHistory(tr)
    tr.insertText(processedText)
  }
  view.dispatch(tr)
}

export function handleSenderPlainTextPaste(view: EditorView, event: ClipboardEvent, mode: SenderEditorMode): boolean {
  const text = event.clipboardData?.getData('text/plain')
  if (!text) return false
  insertSenderPlainText(view, text, mode)
  return true
}
