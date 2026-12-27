import type { Editor } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import type { PluginView } from '@tiptap/pm/state'
import { isImeKeyEvent } from '../ime'
import { syncAutoComplete } from './suggestion-filter'
import type { SenderSuggestionItem, SuggestionState } from './types'

export const SuggestionPluginKey = new PluginKey<SuggestionState>('suggestion')
const emptyState = (): SuggestionState => ({
  active: false,
  range: null,
  query: '',
  filteredSuggestions: [],
  selectedIndex: -1,
  autoCompleteText: '',
  showTabIndicator: false,
})
export function closeSuggestion(view: EditorView): void {
  view.dispatch(view.state.tr.setMeta(SuggestionPluginKey, { type: 'close' }))
}
export function setSuggestionIndex(view: EditorView, index: number): void {
  view.dispatch(view.state.tr.setMeta(SuggestionPluginKey, { type: 'updateIndex', index }))
}
export function selectSuggestion(
  view: EditorView,
  editor: Editor,
  item?: SenderSuggestionItem,
  onSelect?: (item: SenderSuggestionItem) => void | false,
): boolean {
  const state = SuggestionPluginKey.getState(view.state)
  const selected = item ?? state?.filteredSuggestions[state.selectedIndex]
  if (!state?.range || !selected) return false
  if (onSelect?.(selected) !== false) editor.commands.setContent(selected.content)
  editor.commands.focus()
  closeSuggestion(view)
  return true
}
export interface SenderSuggestionPluginOptions {
  editor: Editor
  items: () => SenderSuggestionItem[]
  activeSuggestionKeys?: string[]
  showAutoComplete?: boolean
  filterFn?: (items: SenderSuggestionItem[], query: string) => SenderSuggestionItem[]
  onSelect?: (item: SenderSuggestionItem) => void | false
  view?: (view: EditorView) => PluginView
}
export function createSenderSuggestionPlugin(options: SenderSuggestionPluginOptions): Plugin {
  let dismissedQuery: string | null = null
  return new Plugin({
    key: SuggestionPluginKey,
    state: {
      init: emptyState,
      apply(tr, state) {
        const meta = tr.getMeta(SuggestionPluginKey)
        if (meta?.type === 'close') {
          dismissedQuery = state.query
          return emptyState()
        }
        if (meta?.type === 'updateIndex') {
          const item = state.filteredSuggestions[meta.index]
          const complete = item ? syncAutoComplete(item.content, state.query) : { text: '', showTab: false }
          return {
            ...state,
            selectedIndex: meta.index,
            autoCompleteText: complete.text,
            showTabIndicator: complete.showTab,
          }
        }
        if (!tr.docChanged && !tr.selectionSet && meta?.type !== 'update') return state
        const query = tr.doc.textContent.trim()
        if (dismissedQuery !== null) {
          if (query === dismissedQuery) return state
          dismissedQuery = null
        }
        if (!query) return emptyState()
        const items = options.items()
        const filteredSuggestions = options.filterFn ? options.filterFn(items, query) : items
        if (!filteredSuggestions.length) return emptyState()
        const complete = syncAutoComplete(filteredSuggestions[0].content, query)
        return {
          active: true,
          range: { from: 0, to: tr.doc.content.size },
          query,
          filteredSuggestions,
          selectedIndex: 0,
          autoCompleteText: complete.text,
          showTabIndicator: complete.showTab,
        }
      },
    },
    props: {
      decorations(state) {
        const current = SuggestionPluginKey.getState(state)
        if (
          options.showAutoComplete === false ||
          !current?.active ||
          !current.autoCompleteText ||
          !current.range ||
          state.selection.$head.pos < state.doc.content.size - 1
        )
          return DecorationSet.empty
        const widget = Decoration.widget(
          state.selection.$head.pos,
          () => {
            const container = document.createElement('span')
            container.className = 'suggestion-autocomplete'
            container.contentEditable = 'false'
            const text = document.createElement('span')
            text.className = 'autocomplete-text'
            text.textContent = current.autoCompleteText
            container.appendChild(text)
            if (current.showTabIndicator) {
              const tab = document.createElement('span')
              tab.className = 'tab-hint'
              tab.textContent = 'TAB'
              container.appendChild(tab)
            }
            return container
          },
          { side: 1 },
        )
        return DecorationSet.create(state.doc, [widget])
      },
      handleKeyDown(view, event) {
        if (isImeKeyEvent(event, view)) return false
        const state = SuggestionPluginKey.getState(view.state)
        if (!state?.active) return false
        if (event.key === 'Tab' && state.autoCompleteText) {
          event.preventDefault()
          selectSuggestion(view, options.editor, undefined, options.onSelect)
          return true
        }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault()
          const length = state.filteredSuggestions.length
          setSuggestionIndex(view, (state.selectedIndex + (event.key === 'ArrowDown' ? 1 : -1) + length) % length)
          return true
        }
        if (event.key !== 'Tab' && (options.activeSuggestionKeys ?? ['Enter']).includes(event.key)) {
          event.preventDefault()
          selectSuggestion(view, options.editor, undefined, options.onSelect)
          return true
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          closeSuggestion(view)
          return true
        }
        return false
      },
    },
    view: options.view,
  })
}
