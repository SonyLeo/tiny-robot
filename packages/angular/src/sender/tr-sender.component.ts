import { Editor } from '@tiptap/core'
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
} from '@angular/core'
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from '@angular/forms'
import { canSubmitSender, countGraphemes, hasSenderEditorContent } from '@opentiny/tiny-robot-core/sender'
import {
  createSenderEditorExtensions,
  handleSenderPlainTextPaste,
  isImeKeyEvent,
} from '@opentiny/tiny-robot-core/sender/editor'

export type SenderMode = 'single' | 'multiple'
export type SenderSubmitType = 'enter' | 'ctrlEnter' | 'shiftEnter'

/** Owns Editor lifecycle and value synchronisation, including Angular Forms. */
@Component({
  selector: 'tr-sender',
  exportAs: 'trSender',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tr-sender' },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TrSenderComponent), multi: true }],
  template: `
    <div #editorHost class="tr-sender-editor-host" [attr.data-mode]="currentMode()"></div>
    <div class="tr-sender-actions">
      @if (loading()) {
        <button type="button" aria-label="Cancel" [disabled]="submitDisabled()" (click)="cancel()">Cancel</button>
      } @else {
        @if (content()) {
          <button type="button" aria-label="Clear" [disabled]="isDisabled()" (click)="clear()">Clear</button>
        }
        <button type="button" aria-label="Submit" [disabled]="!canSubmit()" (click)="submit()">Submit</button>
      }
    </div>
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

  readonly modelValueChange = output<string>()
  readonly input = output<string>()
  readonly submitted = output<string>({ alias: 'submit' })
  readonly canceled = output<void>({ alias: 'cancel' })
  readonly cleared = output<void>()
  readonly focused = output<FocusEvent>()
  readonly blurred = output<FocusEvent>()

  private readonly editorHost = viewChild.required<ElementRef<HTMLElement>>('editorHost')
  private readonly destroyRef = inject(DestroyRef)
  private readonly editorState = signal<Editor | null>(null)
  private readonly textState = signal('')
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
  readonly isDisabled = computed(() => this.disabled() || this.formDisabled())
  readonly canSubmit = computed(() => this.canSubmitText(this.content()))

  constructor() {
    afterNextRender(() => this.mountEditor())
    effect(() => this.currentMode.set(this.mode()))
    effect(() => {
      const editor = this.editorState()
      const disabled = this.disabled() || this.formDisabled()
      const mode = this.currentMode()
      const enterkeyhint = this.enterkeyhint()
      if (!editor) return
      untracked(() => editor.setEditable(!disabled))
      editor.view.dom.setAttribute('aria-disabled', String(disabled))
      editor.view.dom.setAttribute('data-mode', mode)
      editor.view.dom.setAttribute('aria-multiline', String(mode === 'multiple'))
      editor.view.dom.setAttribute('enterkeyhint', enterkeyhint)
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
    if (!editor || editor.isDestroyed || !this.canSubmitText(editor.getText())) return false
    this.submitted.emit(editor.getText())
    return true
  }

  cancel(): void {
    if (!this.submitDisabled()) this.canceled.emit()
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
    return this.editorState()?.getText() ?? ''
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
    this.editorState()?.setEditable(!disabled && !this.disabled())
  }

  private canSubmitText(text: string): boolean {
    const maxLength = this.maxLength()
    return canSubmitSender({
      hasEditorContent: hasSenderEditorContent(text, false),
      hasRegisteredContent: false,
      hasExternalContent: false,
      characterCount: maxLength ? countGraphemes(text) : 0,
      maxLength,
      disabled: this.disabled() || this.formDisabled(),
      loading: this.loading(),
      submitDisabled: this.submitDisabled(),
    })
  }

  private mountEditor(): void {
    if (this.editorState() || this.destroyRef.destroyed) return
    const editor = new Editor({
      element: this.editorHost().nativeElement,
      content: this.pendingFormValue ?? this.modelValue() ?? this.defaultValue(),
      editable: !this.disabled() && !this.formDisabled(),
      extensions: createSenderEditorExtensions({ placeholder: () => this.placeholder() }),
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
    this.textState.set(editor.getText())
    this.editorState.set(editor)
  }

  private syncExternalValue(editor: Editor, next: string): void {
    if (this.composing || editor.view.composing || this.compositionTimer !== undefined) {
      this.pendingExternal = next
      return
    }
    if (next === editor.getText()) return
    this.silentSync = true
    try {
      editor.commands.setContent(next, { emitUpdate: false })
      this.textState.set(editor.getText())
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
    const text = editor.getText()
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
