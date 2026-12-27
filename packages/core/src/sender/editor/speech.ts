import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'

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
      chain
        .command(({ tr }) => {
          sessionDoc = tr.doc
          return true
        })
        .run()
      if (editor.state.doc === docBefore) {
        sessionDoc = docBefore
        insertionRange = rangeBefore
      } else {
        editor.commands.focus('end')
      }
    },
  }
}
