import type { Editor, EditorEvents } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import { TEMPLATE_ZERO_WIDTH_REPAIR } from './structured/constants'

export function createSpeechEditorSession() {
  let confirmedTranscript = ''
  let autoReplace = false
  let sessionDoc: ProseMirrorNode | undefined
  let insertionRange: { from: number; to: number } | undefined
  return {
    begin(editor: Editor | undefined, replace = false) {
      confirmedTranscript = ''
      autoReplace = replace
      sessionDoc = editor?.state.doc
      insertionRange = undefined
    },
    reset() {
      confirmedTranscript = ''
      sessionDoc = undefined
      insertionRange = undefined
    },
    insert(editor: Editor | undefined, transcript: string, options: { autoInsert: boolean; customHandler: boolean }) {
      if (autoReplace || options.autoInsert) confirmedTranscript += transcript
      if (sessionDoc !== editor?.state.doc) sessionDoc = undefined
      if (!options.autoInsert || !editor || !transcript || !sessionDoc) return
      const docBefore = editor.state.doc
      const rangeBefore = insertionRange && { ...insertionRange }
      const chain = editor.chain()
      if (autoReplace) {
        chain.setContent({
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: confirmedTranscript }] }],
        })
      } else if (options.customHandler) {
        chain.insertContent(transcript + ' ')
      } else {
        const { from, to } = insertionRange ?? editor.state.selection
        const before = editor.state.doc.resolve(from).nodeBefore?.text ?? ''
        const after = editor.state.doc.resolve(to).nodeAfter?.text ?? ''
        const wordEnd = /[\p{Script=Latin}\p{Nd}]\p{M}*$/u
        const wordStart = /^[\p{Script=Latin}\p{Nd}]/u
        const prefix = wordEnd.test(before) && wordStart.test(confirmedTranscript) ? ' ' : ''
        const suffix = wordEnd.test(confirmedTranscript) && wordStart.test(after) ? ' ' : ''
        const text = prefix + confirmedTranscript + suffix
        chain.insertContentAt({ from, to }, { type: 'text', text }).command(({ tr }) => {
          const end = tr.selection.from
          insertionRange = { from: end - text.length, to: end }
          return true
        })
      }
      let voiceTransaction: Transaction
      chain.command(({ tr }) => {
        // 更新监听器可能同步写入另一份草稿，必须在派发事务前记录本次写入。
        voiceTransaction = tr
        sessionDoc = tr.doc
        return true
      })
      const followAppendedTransactions = ({ transaction, appendedTransactions }: EditorEvents['transaction']) => {
        if (transaction !== voiceTransaction) return
        // 模板修正属于同一次写入，也可能移动已插入文本的位置。
        for (const appended of appendedTransactions) {
          if (!appended.docChanged) continue
          if (!appended.getMeta(TEMPLATE_ZERO_WIDTH_REPAIR)) {
            sessionDoc = undefined
            break
          }
          sessionDoc = appended.doc
          if (insertionRange) {
            const from = appended.mapping.map(insertionRange.from, 1)
            const to = appended.mapping.map(insertionRange.to, -1)
            insertionRange = { from, to: Math.max(from, to) }
          }
        }
      }
      editor.on('transaction', followAppendedTransactions)
      try {
        chain.run()
      } finally {
        editor.off('transaction', followAppendedTransactions)
      }
      if (editor.state.doc === docBefore) {
        sessionDoc = docBefore
        insertionRange = rangeBefore
      } else {
        editor.commands.focus('end')
      }
    },
  }
}
