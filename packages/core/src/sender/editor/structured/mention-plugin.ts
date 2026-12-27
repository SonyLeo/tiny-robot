import type { Editor } from '@tiptap/core'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import type { PluginView } from '@tiptap/pm/state'
import { isImeKeyEvent } from '../ime'
import { generateId } from './id-generator'
import { findTextRange } from './position'
import type { MentionItem, MentionSuggestionState } from './types'

export const MentionPluginKey = new PluginKey<MentionSuggestionState>('mention')
const emptyState = (): MentionSuggestionState => ({
  active: false,
  range: null,
  query: '',
  filteredItems: [],
  selectedIndex: 0,
})

export function closeMention(view: EditorView): void {
  view.dispatch(view.state.tr.setMeta(MentionPluginKey, { type: 'close' }))
}
export function setMentionIndex(view: EditorView, index: number): void {
  view.dispatch(view.state.tr.setMeta(MentionPluginKey, { type: 'updateIndex', index }))
}
export function insertMention(view: EditorView, range: { from: number; to: number }, item: MentionItem): void {
  const { state } = view
  const node = state.schema.nodes.mention.create({
    id: item.id || generateId('mention'),
    label: item.label,
    value: item.value || '',
  })
  const tr = state.tr.delete(range.from, range.to).insert(range.from, [node, state.schema.text(' ')])
  tr.setSelection(TextSelection.create(tr.doc, range.from + 2)).scrollIntoView()
  view.dispatch(tr)
  view.focus()
}
export function selectMention(view: EditorView, item?: MentionItem): boolean {
  const state = MentionPluginKey.getState(view.state)
  const selected = item ?? state?.filteredItems[state.selectedIndex]
  if (!state?.range || !selected) return false
  insertMention(view, state.range, selected)
  return true
}
export interface MentionPluginOptions {
  editor: Editor
  char: string
  items: () => MentionItem[]
  allowSpaces: boolean
  view?: (view: EditorView) => PluginView
  onKeyDown?: (event: KeyboardEvent) => boolean
}
export function createMentionSuggestionPlugin(options: MentionPluginOptions): Plugin {
  return new Plugin({
    key: MentionPluginKey,
    state: {
      init: emptyState,
      apply(tr, state) {
        const meta = tr.getMeta(MentionPluginKey)
        if (meta?.type === 'close') return emptyState()
        if (meta?.type === 'updateIndex')
          return { ...state, selectedIndex: Math.max(0, Math.min(meta.index, state.filteredItems.length - 1)) }
        if (!tr.docChanged && !tr.selectionSet && meta?.type !== 'mention-update') return state
        const match = findTextRange(tr.selection, options.char, options.allowSpaces)
        if (!match) return emptyState()
        const { range, query } = match
        if (state.active && state.range) {
          const start = tr.mapping.mapResult(state.range.from, 1)
          const end = tr.mapping.map(state.range.to, -1)
          if (!start.deleted && start.pos === range.from && end > range.to && end <= tr.selection.$from.end()) {
            const suffix = tr.doc.textBetween(range.to, end, undefined, '\ufffc')
            if (
              !suffix.includes(options.char) &&
              !suffix.includes('\ufffc') &&
              (options.allowSpaces || !suffix.includes(' '))
            )
              range.to = end
          }
        }
        const lower = query.toLowerCase()
        const filteredItems = options
          .items()
          .filter((item) => item.label.toLowerCase().includes(lower) || item.value?.toLowerCase().includes(lower))
        return { active: filteredItems.length > 0, range, query, filteredItems, selectedIndex: 0 }
      },
    },
    props: {
      decorations(state) {
        const current = MentionPluginKey.getState(state)
        return current?.active && current.range
          ? DecorationSet.create(state.doc, [
              Decoration.inline(current.range.from, current.range.to, { class: 'mention-trigger' }),
            ])
          : DecorationSet.empty
      },
      handleKeyDown(view, event) {
        if (isImeKeyEvent(event, view)) return false
        const state = MentionPluginKey.getState(view.state)
        const { $from } = view.state.selection
        if (event.key === 'Backspace' && $from.nodeBefore?.type.name === 'mention') {
          event.preventDefault()
          const pos = $from.pos - $from.nodeBefore.nodeSize
          const tr = view.state.tr.delete(pos, $from.pos).insertText(options.char, pos)
          tr.setSelection(TextSelection.create(tr.doc, pos + options.char.length))
          view.dispatch(tr)
          view.focus()
          return true
        }
        if (!state?.active) return false
        if (event.key === 'Escape') {
          event.preventDefault()
          closeMention(view)
          return true
        }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          if (options.onKeyDown?.(event)) return true
          event.preventDefault()
          setMentionIndex(view, state.selectedIndex + (event.key === 'ArrowDown' ? 1 : -1))
          return true
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          event.preventDefault()
          if (!options.onKeyDown?.(event)) selectMention(view)
          return true
        }
        return false
      },
    },
    view: options.view,
  })
}
