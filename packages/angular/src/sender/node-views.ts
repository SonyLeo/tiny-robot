import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EnvironmentInjector,
  createComponent,
  inject,
  input,
  signal,
} from '@angular/core'
import type { NodeViewRendererProps } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { TemplateSelectDropdownPluginKey, isImeKeyEvent } from '@opentiny/tiny-robot-core/sender/editor'
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom'

@Component({
  selector: 'tr-sender-node-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (kind() === 'mention') {
      <span class="mention" [attr.data-id]="node().attrs['id']">{{ char() }}{{ node().attrs['label'] }}</span>
    } @else if (kind() === 'block') {
      <span class="template-block"
        ><span contenteditable="false">&nbsp;</span><span class="template-block__content" data-node-view-content></span
        ><span contenteditable="false">&nbsp;</span></span
      >
    } @else {
      <span class="template-select" contenteditable="false"
        ><button
          type="button"
          class="template-select__trigger"
          [disabled]="!editable()"
          [attr.aria-expanded]="open()"
          (click)="toggle()"
        >
          {{ label }}
        </button>
        @if (open()) {
          <span class="template-select__dropdown" role="listbox">
            @for (option of options; track option.value) {
              <button
                type="button"
                role="option"
                [attr.aria-selected]="highlighted() === $index"
                (mousedown)="$event.preventDefault()"
                (click)="choose(option.value)"
              >
                {{ option.label }}
              </button>
            }
          </span>
        }
      </span>
    }
  `,
})
export class SenderNodeViewComponent {
  readonly kind = input.required<'mention' | 'block' | 'select'>()
  readonly node = input.required<ProseMirrorNode>()
  readonly props = input.required<NodeViewRendererProps>()
  readonly char = input('@')
  readonly open = signal(false)
  readonly editable = signal(true)
  readonly highlighted = signal(-1)
  private readonly host = inject(ElementRef<HTMLElement>)
  private cleanup: (() => void) | undefined

  get options(): Array<{ label: string; value: string }> {
    return this.node().attrs['options'] ?? []
  }

  get label(): string {
    return (
      this.options.find((item) => item.value === this.node().attrs['value'])?.label ?? this.node().attrs['placeholder']
    )
  }

  toggle(): void {
    if (!this.props().editor.isEditable) return
    if (this.open()) {
      this.close()
      return
    }
    this.open.set(true)
    const props = this.props()
    props.editor.view.dispatch(
      props.editor.state.tr.setMeta(TemplateSelectDropdownPluginKey, {
        type: 'open',
        selectId: this.node().attrs['id'],
      }),
    )
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !this.open() ||
        !props.editor.isEditable ||
        !props.editor.view.dom.contains(event.target as Node) ||
        isImeKeyEvent(event, props.editor.view)
      )
        return
      if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') this.close()
      else if (event.key === 'Enter') {
        const selected = this.options[this.highlighted()]
        if (selected) this.choose(selected.value)
        else this.close()
      } else if (this.options.length) {
        const index = this.highlighted()
        const next =
          event.key === 'ArrowDown'
            ? (index + 1) % this.options.length
            : index <= 0
              ? this.options.length - 1
              : index - 1
        this.highlighted.set(next)
      }
    }
    const onOutside = (event: MouseEvent) => {
      if (!this.host.nativeElement.contains(event.target as Node)) this.close()
    }
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('mousedown', onOutside)
    this.cleanup = () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('mousedown', onOutside)
    }
  }

  close(): void {
    this.open.set(false)
    this.highlighted.set(-1)
    this.cleanup?.()
    this.cleanup = undefined
    const editor = this.props().editor
    if (
      !editor.isDestroyed &&
      TemplateSelectDropdownPluginKey.getState(editor.state)?.selectId === this.node().attrs['id']
    )
      editor.view.dispatch(editor.state.tr.setMeta(TemplateSelectDropdownPluginKey, { type: 'close' }))
  }

  choose(value: string): void {
    if (!this.props().editor.isEditable) return
    const props = this.props()
    const position = props.getPos()
    if (typeof position !== 'number') return
    props.editor.view.dispatch(
      props.editor.state.tr.setNodeMarkup(position, undefined, { ...this.node().attrs, value }),
    )
    this.close()
    this.props().editor.commands.focus()
  }
}

export function createAngularNodeView(
  kind: 'mention' | 'block' | 'select',
  injector: EnvironmentInjector,
  application: ApplicationRef,
) {
  return (props: NodeViewRendererProps) => {
    const host = document.createElement('span')
    if (kind === 'select') host.setAttribute('data-template-select-id', props.node.attrs['id'])
    const component = createComponent(SenderNodeViewComponent, { environmentInjector: injector, hostElement: host })
    component.setInput('kind', kind)
    component.setInput('node', props.node)
    component.setInput('props', props)
    component.setInput('char', props.extension.options.char ?? '@')
    component.instance.editable.set(props.editor.isEditable)
    application.attachView(component.hostView)
    component.changeDetectorRef.detectChanges()
    const onTransaction = () => {
      const dropdown = TemplateSelectDropdownPluginKey.getState(props.editor.state)
      if (
        component.instance.open() &&
        (!props.editor.isEditable || !dropdown?.isOpen || dropdown.selectId !== component.instance.node().attrs['id'])
      ) {
        component.instance.close()
      }
      component.instance.editable.set(props.editor.isEditable)
    }
    if (kind === 'select') props.editor.on('transaction', onTransaction)
    const contentDOM =
      kind === 'block' ? (host.querySelector<HTMLElement>('[data-node-view-content]') ?? undefined) : undefined
    let cleanupPosition: (() => void) | undefined
    let generation = 0
    const position = () => {
      cleanupPosition?.()
      const floating = host.querySelector<HTMLElement>('.template-select__dropdown')
      const reference = host.querySelector<HTMLElement>('.template-select__trigger')
      if (!floating || !reference) return
      const current = ++generation
      floating.style.position = 'fixed'
      cleanupPosition = autoUpdate(reference, floating, () => {
        computePosition(reference, floating, {
          strategy: 'fixed',
          placement: 'bottom-start',
          middleware: [offset(4), flip(), shift({ padding: 8 })],
        }).then(({ x, y }) => {
          if (current !== generation || !floating.isConnected) return
          floating.style.left = x + 'px'
          floating.style.top = y + 'px'
        })
      })
    }
    const observer = kind === 'select' ? new MutationObserver(position) : undefined
    observer?.observe(host, { childList: true, subtree: true })
    return {
      dom: host,
      contentDOM,
      update(node: ProseMirrorNode) {
        if (node.type !== props.node.type) return false
        component.setInput('node', node)
        component.changeDetectorRef.detectChanges()
        return true
      },
      stopEvent(event: Event) {
        return kind === 'select' && host.contains(event.target as Node)
      },
      ignoreMutation(mutation: MutationRecord | { type: 'selection'; target: Node }) {
        if (mutation.type === 'selection') return false
        return !contentDOM?.contains(mutation.target)
      },
      destroy() {
        generation++
        observer?.disconnect()
        cleanupPosition?.()
        if (kind === 'select') component.instance.close()
        if (kind === 'select') props.editor.off('transaction', onTransaction)
        application.detachView(component.hostView)
        component.destroy()
      },
    }
  }
}
