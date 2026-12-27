import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core'
import {
  getSenderClearButtonState,
  getSenderDefaultActionsState,
  getSenderSubmitButtonState,
  shouldShowSenderWordCounter,
} from '@opentiny/tiny-robot-core/sender'
import { SENDER_CONTEXT } from './context'
import { validateUploadFiles } from '@opentiny/tiny-robot-core/attachments'

@Component({
  selector: 'tr-action-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button
    type="button"
    class="tr-action-button tr-action-button-native"
    [class.active]="active()"
    [style.--tr-action-button-size]="dimension()"
    [disabled]="disabled()"
    [attr.aria-label]="label()"
    [attr.title]="tooltip()"
    (click)="pressed.emit($event)"
  >
    <ng-content />
  </button>`,
})
export class TrActionButtonComponent {
  readonly disabled = input(false)
  readonly active = input(false)
  readonly size = input<string | number>()
  readonly tooltip = input<string>()
  readonly label = input<string>()
  readonly pressed = output<MouseEvent>()
  readonly dimension = computed(() => {
    const size = this.size()
    return size === 'small' ? '28px' : size === 'normal' ? '32px' : typeof size === 'number' ? size + 'px' : size
  })
}
@Component({
  selector: 'tr-submit-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button
      type="button"
      class="tr-sender-submit-button tr-action-button-native"
      [attr.aria-label]="context.loading() ? 'Cancel' : 'Submit'"
      [attr.aria-describedby]="tooltip() ? tooltipId : null"
      [disabled]="state().isDisabled"
      (mouseenter)="hover.set(true)"
      (mouseleave)="hover.set(false)"
      (focus)="hover.set(true)"
      (blur)="hover.set(false)"
      (click)="click()"
    >
      {{ context.loading() ? context.stopText() || 'Cancel' : 'Submit' }}
    </button>
    @if (tooltip() && hover()) {
      <span [id]="tooltipId" role="tooltip">{{ tooltip() }}</span>
    }`,
})
export class TrSubmitButtonComponent {
  readonly context = inject(SENDER_CONTEXT)
  readonly hover = signal(false)
  readonly tooltipId = `tr-submit-tooltip-${++tooltipCounter}`
  readonly tooltip = computed(() =>
    this.context.loading() ? undefined : this.context.defaultActions()?.submit?.tooltip,
  )
  readonly state = computed(() =>
    getSenderSubmitButtonState({
      submitDisabled: this.context.submitDisabled() || !!this.context.defaultActions()?.submit?.disabled,
      canSubmit: this.context.canSubmit(),
      loading: this.context.loading(),
    }),
  )
  click() {
    const action = this.state().action
    if (action === 'cancel') this.context.cancel()
    if (action === 'submit') this.context.submit()
  }
}
let tooltipCounter = 0
@Component({
  selector: 'tr-clear-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (state().show) {
    <button
      type="button"
      class="tr-action-button tr-action-button-native"
      aria-label="Clear"
      [disabled]="context.isDisabled() || state().isDisabled"
      [attr.title]="context.defaultActions()?.clear?.tooltip"
      (click)="context.clear()"
    >
      Clear
    </button>
  }`,
})
export class TrClearButtonComponent {
  readonly context = inject(SENDER_CONTEXT)
  readonly state = computed(() =>
    getSenderClearButtonState({
      clearable: this.context.clearable(),
      hasEditorContent: this.context.hasEditorContent(),
      loading: this.context.loading(),
      clearDisabled: !!this.context.defaultActions()?.clear?.disabled,
    }),
  )
}
@Component({
  selector: 'tr-word-counter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (show()) {
    <span class="tr-sender-word-counter"
      ><span [class.is-over-limit]="!!context.maxLength() && context.characterCount() > context.maxLength()!">{{
        context.characterCount()
      }}</span
      >/{{ context.maxLength() }}</span
    >
  }`,
})
export class TrWordCounterComponent {
  readonly context = inject(SENDER_CONTEXT)
  readonly show = computed(() =>
    shouldShowSenderWordCounter({ showWordLimit: this.context.showWordLimit(), maxLength: this.context.maxLength() }),
  )
}
@Component({
  selector: 'tr-default-action-buttons',
  imports: [TrClearButtonComponent, TrSubmitButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (state().showDefaultActions) {
    <div class="tr-default-action-buttons">
      @if (state().showActionGroup) {
        <div class="tr-action-buttons-group"><ng-content /><tr-clear-button /></div>
      }
      @if (state().showSubmitButton) {
        <tr-submit-button />
      }
    </div>
  }`,
})
export class TrDefaultActionButtonsComponent {
  readonly context = inject(SENDER_CONTEXT)
  readonly hasPrepend = input(false)
  readonly state = computed(() => {
    const c = this.context
    const clear = getSenderClearButtonState({
      clearable: c.clearable(),
      hasEditorContent: c.hasEditorContent(),
      loading: c.loading(),
      clearDisabled: !!c.defaultActions()?.clear?.disabled,
    })
    return getSenderDefaultActionsState({
      hasContent: c.hasContent(),
      loading: c.loading(),
      alwaysShowSubmit: c.alwaysShowSubmit(),
      hasPrependActions: this.hasPrepend(),
      showClearButton: clear.show,
    })
  })
}
@Component({
  selector: 'tr-upload-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button
      type="button"
      class="tr-action-button tr-action-button-native"
      [attr.aria-label]="label()"
      [disabled]="disabled() || context.isDisabled()"
      (click)="open()"
    >
      <ng-content />Upload</button
    ><input
      #fileInput
      hidden
      type="file"
      [accept]="accept()"
      [multiple]="multiple()"
      [disabled]="disabled() || context.isDisabled()"
      (change)="change($event)"
    />`,
})
export class TrUploadButtonComponent {
  readonly context = inject(SENDER_CONTEXT)
  readonly accept = input('*')
  readonly multiple = input(true)
  readonly reset = input(true)
  readonly maxCount = input<number>()
  readonly maxSize = input<number>()
  readonly disabled = input(false)
  readonly label = input('Upload')
  readonly selected = output<File[]>({ alias: 'select' })
  readonly error = output<{ error: Error; files?: File[] }>()
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput')
  open() {
    if (!this.disabled() && !this.context.isDisabled()) this.fileInput().nativeElement.click()
  }
  change(event: Event) {
    const element = event.target as HTMLInputElement
    const files = Array.from(element.files ?? [])
    if (this.reset()) element.value = ''
    if (!files.length) return
    const failure = validateUploadFiles(files, { maxCount: this.maxCount(), maxSize: this.maxSize() })
    if (failure) {
      this.error.emit(failure)
      return
    }
    this.selected.emit(files)
  }
}
