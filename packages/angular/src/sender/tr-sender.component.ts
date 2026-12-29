import { Editor, type AnyExtension } from '@tiptap/core'
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  untracked,
  ApplicationRef,
  EnvironmentInjector,
} from '@angular/core'
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from '@angular/forms'
import {
  canSubmitSender,
  countGraphemes,
  hasSenderEditorContent,
  hasSenderContent,
} from '@opentiny/tiny-robot-core/sender'
import { createSenderContentRegistry } from '@opentiny/tiny-robot-core/sender/content'
import {
  createSenderEditorExtensions,
  handleSenderPlainTextPaste,
  isImeKeyEvent,
  BaseTemplateBlock,
  BaseTemplateSelect,
  getSenderSubmission,
  getMentions,
  getTextWithTemplates,
  isSenderStructuredPopupActive,
  type StructuredDataItem,
} from '@opentiny/tiny-robot-core/sender/editor'
import { createAngularNodeView } from './node-views'
import { createAngularPopup } from './popup'
import { SENDER_CONTEXT, type SenderActionConfig } from './context'
import { TrDefaultActionButtonsComponent, TrWordCounterComponent } from './actions'

export type SenderMode = 'single' | 'multiple'
export type SenderSubmitType = 'enter' | 'ctrlEnter' | 'shiftEnter'

/** Owns Editor lifecycle and value synchronisation, including Angular Forms. */
@Component({
  selector: 'tr-sender',
  exportAs: 'trSender',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TrDefaultActionButtonsComponent, TrWordCounterComponent],
  host: { class: 'tr-sender tr-sender-native' },
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TrSenderComponent), multi: true },
    { provide: SENDER_CONTEXT, useExisting: forwardRef(() => TrSenderComponent) },
  ],
  template: `
    <div #editorHost class="tr-sender-editor-host" [attr.data-mode]="currentMode()"></div>
    <ng-content />
    <div class="tr-sender-actions">
      <ng-content select="[senderActionsInline]" />
      <tr-default-action-buttons />
      @if (maxLength()) {
        <tr-word-counter />
      }
    </div>
    @if (currentMode() === 'multiple') {
      <ng-content select="[senderFooter]" /><ng-content select="[senderFooterRight]" />
    }
  `,
})
export class TrSenderComponent implements ControlValueAccessor {
  readonly modelValue = input<string>()
  readonly defaultValue = input('')
  readonly mode = input<SenderMode>('single')
  readonly submitType = input<SenderSubmitType>('enter')
  readonly placeholder = input('请输入内容...')
  readonly enterkeyhint = input('send')
  readonly disabled = input(false)
  readonly loading = input(false)
  readonly maxLength = input<number>()
  readonly submitDisabled = input(false)
  readonly clearable = input(true)
  readonly showWordLimit = input(false)
  readonly alwaysShowSubmit = input(true)
  readonly hasExternalContent = input(false)
  readonly stopText = input<string>()
  readonly defaultActions = input<{ submit?: SenderActionConfig; clear?: SenderActionConfig }>()
  readonly extensions = input<AnyExtension[]>([])

  readonly modelValueChange = output<string>()
  readonly input = output<string>()
  readonly submitted = output<string>({ alias: 'submit' })
  readonly structuredSubmit = output<{
    text: string
    structuredData?: StructuredDataItem[]
    extra?: { externalPayloads: Array<{ source: string; payload: unknown }> }
  }>()
  readonly canceled = output<void>({ alias: 'cancel' })
  readonly cleared = output<void>()
  readonly focused = output<FocusEvent>()
  readonly blurred = output<FocusEvent>()

  private readonly editorHost = viewChild.required<ElementRef<HTMLElement>>('editorHost')
  private readonly destroyRef = inject(DestroyRef)
  private readonly environmentInjector = inject(EnvironmentInjector)
  private readonly application = inject(ApplicationRef)
  private readonly editorState = signal<Editor | null>(null)
  private readonly textState = signal('')
  private readonly documentVersion = signal(0)
  private readonly registryVersion = signal(0)
  private readonly registry = createSenderContentRegistry()
  private readonly formDisabled = signal(false)
  private composing = false
  private pendingExternal: string | undefined
  private compositionTimer: ReturnType<typeof setTimeout> | undefined
  private silentSync = false
  private pendingFormValue: string | undefined
  private formOnChange: (value: string) => void = () => undefined
  private formOnTouched: () => void = () => undefined

  readonly editor = this.editorState.asReadonly()
  readonly content = this.textState.asReadonly()
  readonly currentMode = signal<SenderMode>('single')
  readonly hasEditorContent = computed(() => {
    this.documentVersion()
    const editor = this.editorState()
    if (!editor || editor.isDestroyed) return false
    const text = getTextWithTemplates(editor)
    return hasSenderEditorContent(text, !text.trim() && getMentions(editor).length > 0)
  })
  readonly isDisabled = computed(() => this.disabled() || this.formDisabled())
  readonly characterCount = computed(() => {
    this.documentVersion()
    const editor = this.editorState()
    return editor && !editor.isDestroyed ? countGraphemes(getTextWithTemplates(editor)) : 0
  })
  readonly hasContent = computed(() => {
    this.registryVersion()
    return hasSenderContent({
      hasEditorContent: this.hasEditorContent(),
      hasRegisteredContent: this.registry.hasContent(),
      hasExternalContent: this.hasExternalContent(),
    })
  })
  readonly registerContent = this.registry.registerContent
  readonly notifyContent = this.registry.notify
  readonly canSubmit = computed(() => {
    if (this.isDisabled() || this.loading()) return false
    this.documentVersion()
    this.registryVersion()
    const editor = this.editorState()
    return this.canSubmitText(editor && !editor.isDestroyed ? getTextWithTemplates(editor) : this.content())
  })

  constructor() {
    const unsubscribe = this.registry.subscribe(() => this.registryVersion.update((version) => version + 1))
    this.destroyRef.onDestroy(() => {
      unsubscribe()
      this.registry.dispose()
    })
    afterNextRender(() => this.mountEditor())
    effect(() => this.currentMode.set(this.mode()))
    effect(() => {
      const editor = this.editorState()
      const disabled = this.disabled() || this.formDisabled()
      const mode = this.currentMode()
      const enterkeyhint = this.enterkeyhint()
      if (!editor) return
      untracked(() => editor.setEditable(!disabled, false))
      editor.view.dom.setAttribute('aria-disabled', String(disabled))
      editor.view.dom.setAttribute('data-mode', mode)
      editor.view.dom.setAttribute('aria-multiline', String(mode === 'multiple'))
      editor.view.dom.setAttribute('enterkeyhint', enterkeyhint)
      untracked(() => editor.view.dispatch(editor.state.tr))
    })
    effect(() => {
      const editor = this.editorState()
      this.placeholder()
      if (editor) untracked(() => editor.view.dispatch(editor.state.tr))
    })
    effect(() => {
      const editor = this.editorState()
      const external = this.modelValue()
      if (editor && external !== undefined) untracked(() => this.syncExternalValue(editor, external))
    })
    this.destroyRef.onDestroy(() => this.destroyEditor())
  }

  submit(): boolean {
    const editor = this.editorState()
    if (this.isDisabled() || this.loading()) return false
    if (!editor || editor.isDestroyed || !this.canSubmitText(getTextWithTemplates(editor))) return false
    const submission = getSenderSubmission(editor)
    this.submitted.emit(submission.text)
    const externalPayloads = this.registry.getPayloads()
    this.structuredSubmit.emit(externalPayloads.length ? { ...submission, extra: { externalPayloads } } : submission)
    return true
  }

  cancel(): void {
    if (!this.submitDisabled() && !this.defaultActions()?.submit?.disabled) this.canceled.emit()
  }

  clear(): void {
    const editor = this.editorState()
    if (!editor || editor.isDestroyed || this.isDisabled() || this.loading()) return
    editor.commands.clearContent()
    this.cleared.emit()
    editor.commands.focus()
  }

  focus(): void {
    this.editorState()?.commands.focus()
  }
  blur(): void {
    this.editorState()?.commands.blur()
  }
  setContent(content: string): void {
    this.editorState()?.commands.setContent(content)
  }
  getContent(): string {
    return this.editorState()?.getText({ blockSeparator: String.fromCharCode(10) }) ?? ''
  }

  writeValue(value: string | null): void {
    const next = value ?? ''
    this.pendingFormValue = next
    const editor = this.editorState()
    if (editor) this.syncExternalValue(editor, next)
  }

  registerOnChange(fn: (value: string) => void): void {
    this.formOnChange = fn
  }
  registerOnTouched(fn: () => void): void {
    this.formOnTouched = fn
  }
  setDisabledState(disabled: boolean): void {
    this.formDisabled.set(disabled)
    this.editorState()?.setEditable(!disabled && !this.disabled(), false)
  }

  private canSubmitText(text: string): boolean {
    if (this.isDisabled() || this.loading()) return false
    const maxLength = this.maxLength()
    return canSubmitSender({
      hasEditorContent: hasSenderEditorContent(
        text,
        !text.trim() && !!this.editorState() && getMentions(this.editorState()!).length > 0,
      ),
      hasRegisteredContent: this.registry.hasContent(),
      hasExternalContent: this.hasExternalContent(),
      characterCount: maxLength ? countGraphemes(text) : 0,
      maxLength,
      disabled: this.disabled() || this.formDisabled(),
      loading: this.loading(),
      submitDisabled: this.submitDisabled() || !!this.defaultActions()?.submit?.disabled,
    })
  }

  private structuredExtensions(): AnyExtension[] {
    const injector = this.environmentInjector
    const application = this.application
    return this.extensions().map((extension) => {
      if (extension.name === 'mention') {
        return extension.extend({
          addNodeView() {
            return createAngularNodeView('mention', injector, application)
          },
          addProseMirrorPlugins() {
            this.options.view = (view: import('@tiptap/pm/view').EditorView) =>
              createAngularPopup(view, 'mention', () => this.editor, injector, application)
            return this.parent?.() ?? []
          },
        })
      }
      if (extension.name === 'suggestion') {
        return extension.extend({
          addProseMirrorPlugins() {
            this.options.view = (view: import('@tiptap/pm/view').EditorView) =>
              createAngularPopup(
                view,
                'suggestion',
                () => this.editor,
                injector,
                application,
                this.options.onSelect,
                this.options.popupWidth,
              )
            return this.parent?.() ?? []
          },
        })
      }
      if (extension.name === 'template') {
        const block = BaseTemplateBlock.extend({
          addNodeView() {
            return createAngularNodeView('block', injector, application)
          },
        })
        const select = BaseTemplateSelect.extend({
          addNodeView() {
            return createAngularNodeView('select', injector, application)
          },
        })
        return extension.configure({ blockExtension: block, selectExtension: select })
      }
      return extension
    })
  }

  private mountEditor(): void {
    if (this.editorState() || this.destroyRef.destroyed) return
    const editor = new Editor({
      element: this.editorHost().nativeElement,
      content: this.pendingFormValue ?? this.modelValue() ?? this.defaultValue(),
      editable: !this.disabled() && !this.formDisabled(),
      extensions: createSenderEditorExtensions({
        placeholder: () => this.placeholder(),
        extensions: this.structuredExtensions(),
      }),
      coreExtensionOptions: { clipboardTextSerializer: { blockSeparator: String.fromCharCode(10) } },
      editorProps: {
        attributes: {
          class: 'tr-sender-editor',
          enterkeyhint: this.enterkeyhint(),
          role: 'textbox',
          'aria-multiline': String(this.mode() === 'multiple'),
        },
        handleDOMEvents: {
          input: (_view, event) => {
            // The component input output carries text. Keep native input inside
            // the editor while allowing ProseMirror's own handler to run.
            event.stopPropagation()
            return false
          },
          compositionstart: () => {
            clearTimeout(this.compositionTimer)
            this.compositionTimer = undefined
            this.composing = true
            return false
          },
          compositionend: () => {
            this.composing = false
            clearTimeout(this.compositionTimer)
            this.compositionTimer = setTimeout(() => {
              this.compositionTimer = undefined
              this.flushPendingExternal()
            }, 0)
            return false
          },
        },
        handlePaste: (view, event) => handleSenderPlainTextPaste(view, event, this.currentMode()),
        handleKeyDown: (view, event) => {
          if (this.isDisabled() || this.composing || isImeKeyEvent(event, view) || event.key !== 'Enter') return false
          if (isSenderStructuredPopupActive(editor)) return false
          const modifier = event.ctrlKey || event.metaKey
          const submitType = this.submitType()
          const shouldSubmit =
            (submitType === 'enter' && !event.shiftKey && !modifier) ||
            (submitType === 'ctrlEnter' && modifier && !event.shiftKey) ||
            (submitType === 'shiftEnter' && event.shiftKey && !modifier)
          if (shouldSubmit) {
            event.preventDefault()
            this.submit()
            return true
          }
          const shouldInsertNewline = submitType === 'enter' ? event.shiftKey || modifier : !event.shiftKey && !modifier
          if (shouldInsertNewline) {
            event.preventDefault()
            this.currentMode.set('multiple')
            editor.commands.splitBlock()
            return true
          }
          return false
        },
      },
      // Transaction sees the final state after ProseMirror appendTransaction plugins.
      onTransaction: ({ editor: current }) => this.refreshContent(current),
      onUpdate: ({ editor: current }) => this.refreshContent(current),
      onFocus: ({ event }) => this.focused.emit(event as FocusEvent),
      onBlur: ({ event }) => {
        this.formOnTouched()
        this.blurred.emit(event as FocusEvent)
      },
    })
    this.textState.set(editor.getText({ blockSeparator: String.fromCharCode(10) }))
    this.editorState.set(editor)
  }

  private syncExternalValue(editor: Editor, next: string): void {
    if (this.composing || editor.view.composing || this.compositionTimer !== undefined) {
      this.pendingExternal = next
      return
    }
    if (next === editor.getText({ blockSeparator: String.fromCharCode(10) })) return
    this.silentSync = true
    try {
      editor.commands.setContent(next, { emitUpdate: false })
      this.textState.set(editor.getText({ blockSeparator: String.fromCharCode(10) }))
    } finally {
      this.silentSync = false
    }
  }

  private flushPendingExternal(): void {
    const editor = this.editorState()
    if (!editor || editor.isDestroyed || this.composing || editor.view.composing) return
    const pending = this.pendingExternal
    this.pendingExternal = undefined
    if (pending !== undefined) this.syncExternalValue(editor, pending)
  }

  private refreshContent(editor: Editor): void {
    if (editor.isDestroyed || this.destroyRef.destroyed) return
    this.documentVersion.update((version) => version + 1)
    const text = editor.getText({ blockSeparator: String.fromCharCode(10) })
    const previousText = this.textState()
    this.textState.set(text)
    if (this.silentSync || text === previousText) return
    this.formOnChange(text)
    this.modelValueChange.emit(text)
    this.input.emit(text)
  }

  private destroyEditor(): void {
    clearTimeout(this.compositionTimer)
    this.compositionTimer = undefined
    this.pendingExternal = undefined
    const editor = this.editorState()
    this.editorState.set(null)
    editor?.destroy()
  }
}
