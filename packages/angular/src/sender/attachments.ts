import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core'
import {
  normalizeAttachments,
  formatFileSize,
  type Attachment,
  type FileTypeMatcher,
} from '@opentiny/tiny-robot-core/attachments'
import { SENDER_CONTEXT } from './context'

export interface AttachmentAction {
  type: string
  label: string
  handler?: (file: Attachment) => void
}
@Component({
  selector: 'tr-attachments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'tr-attachments tr-attachments-native' },
  template: `
    <div class="tr-attachments__file-list" [class.wrap]="wrap()" [class.no-wrap]="!wrap()">
      @for (file of files(); track file.id) {
        <div [class]="picture() ? 'tr-file-card--picture' : 'tr-file-card'" [attr.data-file-type]="file.fileType">
          @if (!disabled()) {
            <button type="button" class="tr-file-card__close-btn" aria-label="移除文件" (click)="removeFile(file)">
              ×
            </button>
          }
          @if (picture()) {
            <button type="button" class="tr-file-card__picture-container" (click)="openPreview($event, file)">
              <img [src]="imageUrl(file)" [alt]="file.name || ''" />
            </button>
          } @else {
            <div class="tr-file-card__icon">{{ file.fileType }}</div>
            <div class="tr-file-card__content">
              <div class="tr-file-card__name">{{ file.name }}</div>
              @if (file.status === 'error') {
                <span>上传失败</span><button type="button" (click)="retry.emit(file)">重试</button>
              } @else if (file.status === 'uploading') {
                <span>上传中...</span>
              } @else {
                <span>{{ file.fileType?.toUpperCase() }} {{ file.size ? format(file.size) : '' }}</span>
                <div class="tr-file-card__actions">
                  @for (action of actions(); track $index) {
                    @if (action.type === 'download') {
                      <a [href]="file.url || '#'" [download]="file.name || ''" (click)="downloadFile($event, file)">{{
                        action.label
                      }}</a>
                    } @else {
                      <button type="button" (click)="perform($event, action, file)">{{ action.label }}</button>
                    }
                  }
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
    @if (currentPreview(); as file) {
      <div role="dialog" aria-label="图片预览" class="tr-image-preview">
        <button type="button" aria-label="关闭" (click)="previewIndex.set(null)">关闭</button
        ><button type="button" aria-label="上一张" [disabled]="previewIndex() === 0" (click)="move(-1)">上一张</button
        ><img [src]="imageUrl(file)" [alt]="file.name || ''" /><button
          type="button"
          aria-label="下一张"
          [disabled]="previewIndex() === previewFiles().length - 1"
          (click)="move(1)"
        >
          下一张
        </button>
        @for (image of previewFiles(); track image.id; let index = $index) {
          <button type="button" [attr.aria-label]="image.name" (click)="previewIndex.set(index)">
            <img [src]="imageUrl(image)" alt="" />
          </button>
        }
      </div>
    }
  `,
})
export class TrAttachmentsComponent {
  readonly items = input<Attachment[]>([])
  readonly disabled = input(false)
  readonly wrap = input(false)
  readonly variant = input<'auto' | 'card' | 'picture'>('auto')
  readonly fileMatchers = input<FileTypeMatcher[]>([])
  readonly actions = input<AttachmentAction[]>([
    { type: 'download', label: '下载' },
    { type: 'preview', label: '预览' },
  ])
  readonly itemsChange = output<Attachment[]>()
  readonly remove = output<Attachment>()
  readonly retry = output<Attachment>()
  readonly download = output<{ event: MouseEvent; file: Attachment }>()
  readonly preview = output<{ event: MouseEvent; file: Attachment }>()
  readonly action = output<{ action: AttachmentAction; file: Attachment }>()
  readonly files = signal<Attachment[]>([])
  readonly previewIndex = signal<number | null>(null)
  readonly format = formatFileSize
  readonly picture = computed(
    () =>
      this.variant() === 'picture' ||
      (this.variant() === 'auto' && this.files().length > 0 && this.files().every((file) => file.fileType === 'image')),
  )
  readonly previewFiles = computed(() =>
    this.files().filter((file) => file.fileType === 'image' && file.status === 'success'),
  )
  readonly currentPreview = computed(() => {
    const index = this.previewIndex()
    return index === null ? undefined : this.previewFiles()[index]
  })
  private readonly context = inject(SENDER_CONTEXT, { optional: true })
  private readonly destroyRef = inject(DestroyRef)
  private readonly urls = new Map<File, string>()
  constructor() {
    effect(() => {
      const files = normalizeAttachments(this.items(), { fileMatchers: this.fileMatchers() })
      untracked(() => this.files.set(files))
    })
    const unregister = this.context?.registerContent('attachments', () => this.files())
    effect(() => {
      this.files()
      untracked(() => this.context?.notifyContent())
    })
    this.destroyRef.onDestroy(() => {
      unregister?.()
      for (const url of this.urls.values()) URL.revokeObjectURL(url)
      this.urls.clear()
    })
  }
  imageUrl(file: Attachment): string {
    if (file.url) return file.url
    if (!file.rawFile) return ''
    let url = this.urls.get(file.rawFile)
    if (!url) {
      url = URL.createObjectURL(file.rawFile)
      this.urls.set(file.rawFile, url)
    }
    return url
  }
  removeFile(file: Attachment) {
    if (this.disabled()) return
    const remaining = this.files().filter((item) => item.id !== file.id)
    this.files.set(remaining)
    this.remove.emit(file)
    this.itemsChange.emit(remaining)
  }
  openPreview(event: MouseEvent, file: Attachment) {
    this.preview.emit({ event, file })
    if (event.defaultPrevented) return
    const index = this.previewFiles().findIndex((item) => item.id === file.id)
    if (index >= 0) this.previewIndex.set(index)
  }
  downloadFile(event: MouseEvent, file: Attachment) {
    this.download.emit({ event, file })
    if (event.defaultPrevented || file.url || !file.rawFile) return
    event.preventDefault()
    const url = URL.createObjectURL(file.rawFile)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name ?? file.rawFile.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
  perform(event: MouseEvent, action: AttachmentAction, file: Attachment) {
    if (action.type === 'preview') this.openPreview(event, file)
    else {
      action.handler?.(file)
      this.action.emit({ action, file })
    }
  }
  move(delta: number) {
    const index = this.previewIndex()
    if (index !== null) this.previewIndex.set(index + delta)
  }
}
