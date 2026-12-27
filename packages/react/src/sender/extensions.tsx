import { ReactNodeViewRenderer, ReactRenderer } from '@tiptap/react'
import type { EditorView } from '@tiptap/pm/view'
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom'
import {
  BaseMention,
  BaseSuggestion,
  BaseTemplate,
  BaseTemplateBlock,
  BaseTemplateSelect,
  MentionPluginKey,
  SuggestionPluginKey,
  selectMention,
  setMentionIndex,
  selectSuggestion,
  setSuggestionIndex,
  closeMention,
  closeSuggestion,
  processHighlights,
  type MentionItem,
  type SenderMentionOptions,
  type SenderSuggestionItem,
  type SenderSuggestionOptions,
  type SenderTemplateOptions,
  type TemplateItem,
} from '@opentiny/tiny-robot-core/sender/editor'
import { MentionNodeView, TemplateBlockNodeView, TemplateSelectNodeView } from './node-views'

const MentionView = BaseMention.extend({
  addNodeView() {
    return ReactNodeViewRenderer(MentionNodeView)
  },
})
const BlockView = BaseTemplateBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(TemplateBlockNodeView)
  },
})
const SelectView = BaseTemplateSelect.extend({
  addNodeView() {
    return ReactNodeViewRenderer(TemplateSelectNodeView)
  },
})

interface CandidateListProps {
  view: EditorView
  kind: 'mention' | 'suggestion'
  items: Array<MentionItem | SenderSuggestionItem>
  editor: import('@tiptap/core').Editor
  onSelect?: SenderSuggestionOptions['onSelect']
  selectedIndex: number
  query: string
}
function CandidateList({ view, kind, items, editor, onSelect, selectedIndex, query }: CandidateListProps) {
  return (
    <div role="listbox">
      {items.map((item, index) => (
        <button
          type="button"
          role="option"
          aria-label={'content' in item ? (item.label ?? item.content) : item.label}
          aria-selected={index === selectedIndex}
          className={
            (kind === 'mention' ? 'mention-item' : 'suggestion-list__item') +
            (index === selectedIndex ? ' is-selected highlighted' : '')
          }
          key={index}
          onMouseEnter={() => (kind === 'mention' ? setMentionIndex(view, index) : setSuggestionIndex(view, index))}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            kind === 'mention'
              ? selectMention(view, item as MentionItem)
              : selectSuggestion(view, editor, item as SenderSuggestionItem, onSelect)
          }
        >
          {kind === 'suggestion'
            ? processHighlights(item as SenderSuggestionItem, query).map((part, partIndex) => (
                <span
                  key={partIndex}
                  className={part.isMatch ? 'suggestion-list__text--match' : 'suggestion-list__text--normal'}
                >
                  {part.text}
                </span>
              ))
            : item.label}
        </button>
      ))}
    </div>
  )
}

function popupView(
  view: EditorView,
  kind: 'mention' | 'suggestion',
  getEditor: () => import('@tiptap/core').Editor,
  onSelect?: SenderSuggestionOptions['onSelect'],
  popupWidth: number | string = 400,
) {
  let host: HTMLElement | undefined
  let renderer: ReactRenderer<unknown, CandidateListProps> | undefined
  let cleanupPosition: (() => void) | undefined
  let generation = 0
  const update = () => {
    const state = kind === 'mention' ? MentionPluginKey.getState(view.state) : SuggestionPluginKey.getState(view.state)
    if (!state?.active || !view.editable) {
      generation++
      cleanupPosition?.()
      cleanupPosition = undefined
      if (host) host.style.display = 'none'
      return
    }
    if (!host) {
      host = document.createElement('div')
      host.className = 'tr-sender-popup ' + (kind === 'mention' ? 'mention-list' : 'suggestion-list')
      host.style.position = 'fixed'
      document.body.appendChild(host)
      renderer = new ReactRenderer(CandidateList, {
        editor: getEditor(),
        props: { view, kind, items: [], editor: getEditor(), onSelect, selectedIndex: -1, query: '' },
      })
      host.appendChild(renderer.element)
    }
    host.style.display = ''
    if (kind === 'suggestion')
      host.style.width =
        typeof popupWidth === 'number'
          ? popupWidth + 'px'
          : popupWidth.endsWith('%')
            ? (view.dom.getBoundingClientRect().width * parseFloat(popupWidth)) / 100 + 'px'
            : popupWidth
    cleanupPosition?.()
    const reference =
      kind === 'mention' ? (view.dom.querySelector<HTMLElement>('.mention-trigger') ?? view.dom) : view.dom
    const popup = host
    const currentGeneration = ++generation
    cleanupPosition = autoUpdate(reference, popup, () => {
      computePosition(reference, popup, {
        placement: kind === 'mention' ? 'bottom-start' : 'top-start',
        strategy: 'fixed',
        middleware: [offset(8), flip(), shift({ padding: 8 })],
      }).then(({ x, y }) => {
        if (currentGeneration !== generation || !popup.isConnected) return
        popup.style.left = x + 'px'
        popup.style.top = y + 'px'
      })
    })
    const mention = MentionPluginKey.getState(view.state)
    const suggestion = SuggestionPluginKey.getState(view.state)
    const items = kind === 'mention' ? (mention?.filteredItems ?? []) : (suggestion?.filteredSuggestions ?? [])
    renderer?.updateProps({ items, selectedIndex: state.selectedIndex, query: state.query })
  }
  const outside = (event: MouseEvent) => {
    const target = event.target as Node
    if (!view.dom.contains(target) && !host?.contains(target)) {
      if (kind === 'mention' && MentionPluginKey.getState(view.state)?.active) closeMention(view)
      if (kind === 'suggestion' && SuggestionPluginKey.getState(view.state)?.active) closeSuggestion(view)
    }
  }
  document.addEventListener('mousedown', outside)
  update()
  return {
    update,
    destroy() {
      generation++
      document.removeEventListener('mousedown', outside)
      cleanupPosition?.()
      renderer?.destroy()
      host?.remove()
    },
  }
}

export const Mention = MentionView.extend({
  addProseMirrorPlugins() {
    this.options.view = (view) => popupView(view, 'mention', () => this.editor)
    return this.parent?.() ?? []
  },
})
export const Suggestion = BaseSuggestion.extend<SenderSuggestionOptions & { popupWidth?: number | string }>({
  addProseMirrorPlugins() {
    this.options.view = (view) =>
      popupView(view, 'suggestion', () => this.editor, this.options.onSelect, this.options.popupWidth)
    return this.parent?.() ?? []
  },
})
export const Template = BaseTemplate.configure({ blockExtension: BlockView, selectExtension: SelectView })

export function mention(
  items: MentionItem[],
  char = '@',
  options: Partial<Omit<SenderMentionOptions, 'items' | 'char'>> = {},
) {
  return Mention.configure({ ...options, items, char })
}
export function suggestion(
  items: SenderSuggestionItem[],
  options: Partial<Omit<SenderSuggestionOptions, 'items'>> & { popupWidth?: number | string } = {},
) {
  return Suggestion.configure({ ...options, items })
}
export function template(_items: TemplateItem[], options: SenderTemplateOptions = {}) {
  return Template.configure(options)
}
