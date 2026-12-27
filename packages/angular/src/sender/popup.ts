import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  EnvironmentInjector,
  createComponent,
  input,
} from '@angular/core'
import type { Editor } from '@tiptap/core'
import type { EditorView } from '@tiptap/pm/view'
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom'
import {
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
  type SenderSuggestionItem,
  type SenderSuggestionOptions,
} from '@opentiny/tiny-robot-core/sender/editor'

@Component({
  selector: 'tr-sender-popup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="listbox">
      @for (item of items(); track $index) {
        <button
          type="button"
          role="option"
          [attr.aria-label]="item.label || content(item)"
          [attr.aria-selected]="$index === selectedIndex()"
          [class]="kind() === 'mention' ? 'mention-item' : 'suggestion-list__item'"
          [class.is-selected]="$index === selectedIndex()"
          [class.highlighted]="$index === selectedIndex()"
          (mousedown)="$event.preventDefault()"
          (mouseenter)="hover($index)"
          (click)="select(item)"
        >
          @if (kind() === 'suggestion') {
            @for (part of highlights(item); track $index) {
              <span [class]="part.isMatch ? 'suggestion-list__text--match' : 'suggestion-list__text--normal'">{{
                part.text
              }}</span>
            }
          } @else {
            {{ item.label }}
          }
        </button>
      }
    </div>
  `,
})
export class SenderPopupComponent {
  readonly kind = input.required<'mention' | 'suggestion'>()
  readonly items = input.required<Array<MentionItem | SenderSuggestionItem>>()
  readonly view = input.required<EditorView>()
  readonly editor = input.required<Editor>()
  readonly onSelect = input<SenderSuggestionOptions['onSelect']>()
  readonly selectedIndex = input(-1)
  readonly query = input('')
  highlights(item: MentionItem | SenderSuggestionItem) {
    return processHighlights(item as SenderSuggestionItem, this.query())
  }
  content(item: MentionItem | SenderSuggestionItem): string {
    return 'content' in item ? item.content : item.label
  }
  hover(index: number): void {
    if (this.kind() === 'mention') setMentionIndex(this.view(), index)
    else setSuggestionIndex(this.view(), index)
  }
  select(item: MentionItem | SenderSuggestionItem): void {
    if (!this.view().editable) return
    if (this.kind() === 'mention') selectMention(this.view(), item as MentionItem)
    else selectSuggestion(this.view(), this.editor(), item as SenderSuggestionItem, this.onSelect())
  }
}

export function createAngularPopup(
  view: EditorView,
  kind: 'mention' | 'suggestion',
  editor: () => Editor,
  injector: EnvironmentInjector,
  application: ApplicationRef,
  onSelect?: SenderSuggestionOptions['onSelect'],
  popupWidth: number | string = 400,
) {
  let host: HTMLElement | undefined
  let component: ReturnType<typeof createComponent<SenderPopupComponent>> | undefined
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
      component = createComponent(SenderPopupComponent, { environmentInjector: injector, hostElement: host })
      component.setInput('kind', kind)
      component.setInput('view', view)
      component.setInput('editor', editor())
      component.setInput('onSelect', onSelect)
      application.attachView(component.hostView)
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
        if (generation !== currentGeneration || !popup.isConnected) return
        popup.style.left = x + 'px'
        popup.style.top = y + 'px'
      })
    })
    const items =
      kind === 'mention'
        ? MentionPluginKey.getState(view.state)?.filteredItems
        : SuggestionPluginKey.getState(view.state)?.filteredSuggestions
    component?.setInput('items', items ?? [])
    component?.setInput('selectedIndex', state.selectedIndex)
    component?.setInput('query', state.query)
    component?.changeDetectorRef.detectChanges()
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
      if (component) {
        application.detachView(component.hostView)
        component.destroy()
      }
      host?.remove()
    },
  }
}
