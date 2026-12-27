import { useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import {
  normalizeAttachments,
  formatFileSize,
  type Attachment,
  type FileTypeMatcher,
} from '@opentiny/tiny-robot-core/attachments'
import { SenderContext } from './context'

export interface AttachmentAction {
  type: string
  label: string
  handler?: (file: Attachment) => void
}
export interface AttachmentsProps {
  items?: Attachment[]
  disabled?: boolean
  wrap?: boolean
  variant?: 'auto' | 'card' | 'picture'
  fileMatchers?: FileTypeMatcher[]
  fileIcons?: Record<string, ReactNode>
  actions?: AttachmentAction[]
  onItemsChange?: (items: Attachment[]) => void
  onRemove?: (file: Attachment) => void
  onRetry?: (file: Attachment) => void
  onDownload?: (event: MouseEvent, file: Attachment) => void
  onPreview?: (event: MouseEvent, file: Attachment) => void
  onAction?: (payload: { action: AttachmentAction; file: Attachment }) => void
}
const defaultActions = [
  { type: 'download', label: '下载' },
  { type: 'preview', label: '预览' },
]
const emptyItems: Attachment[] = []
export function Attachments({
  items = emptyItems,
  disabled,
  wrap = false,
  variant = 'auto',
  fileMatchers,
  fileIcons,
  actions = defaultActions,
  onItemsChange,
  onRemove,
  onRetry,
  onDownload,
  onPreview,
  onAction,
}: AttachmentsProps) {
  const context = useContext(SenderContext)
  const normalized = useMemo(() => normalizeAttachments(items, { fileMatchers }), [items, fileMatchers])
  const [files, setFiles] = useState(normalized)
  const filesRef = useRef(files)
  const urls = useRef(new Map<File, string>())
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)
  useEffect(() => {
    setFiles(normalized)
  }, [normalized])
  useEffect(() => {
    filesRef.current = files
    context?.notifyContent()
  }, [files, context?.notifyContent])
  useEffect(() => context?.registerContent('attachments', () => filesRef.current), [context?.registerContent])
  useEffect(
    () => () => {
      for (const url of urls.current.values()) URL.revokeObjectURL(url)
      urls.current.clear()
    },
    [],
  )
  const imageUrl = (file: Attachment) => {
    if (file.url) return file.url
    if (!file.rawFile) return ''
    let url = urls.current.get(file.rawFile)
    if (!url) {
      url = URL.createObjectURL(file.rawFile)
      urls.current.set(file.rawFile, url)
    }
    return url
  }
  const previewFiles = files.filter((file) => file.fileType === 'image' && file.status === 'success')
  const openPreview = (event: MouseEvent, file: Attachment) => {
    onPreview?.(event, file)
    if (!event.defaultPrevented) {
      const index = previewFiles.findIndex((item) => item.id === file.id)
      if (index >= 0) setPreviewIndex(index)
    }
  }
  const download = (event: MouseEvent, file: Attachment) => {
    onDownload?.(event, file)
    if (event.defaultPrevented || file.url || !file.rawFile) return
    event.preventDefault()
    const url = URL.createObjectURL(file.rawFile)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name ?? file.rawFile.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
  const picture =
    variant === 'picture' ||
    (variant === 'auto' && files.length > 0 && files.every((file) => file.fileType === 'image'))
  return (
    <div className="tr-attachments tr-attachments-native">
      <div className={`tr-attachments__file-list ${wrap ? 'wrap' : 'no-wrap'}`}>
        {files.map((file) => (
          <div
            key={file.id}
            className={picture ? 'tr-file-card--picture' : 'tr-file-card'}
            data-file-type={file.fileType}
          >
            {!disabled && (
              <button
                type="button"
                aria-label="移除文件"
                className="tr-file-card__close-btn"
                onClick={() => {
                  const remaining = filesRef.current.filter((item) => item.id !== file.id)
                  filesRef.current = remaining
                  setFiles(remaining)
                  onRemove?.(file)
                  onItemsChange?.(remaining)
                }}
              >
                ×
              </button>
            )}
            {picture ? (
              <button
                type="button"
                className="tr-file-card__picture-container"
                onClick={(event) => openPreview(event, file)}
              >
                <img src={imageUrl(file)} alt={file.name} />
              </button>
            ) : (
              <>
                <div className="tr-file-card__icon">{fileIcons?.[file.fileType ?? 'other'] ?? file.fileType}</div>
                <div className="tr-file-card__content">
                  <div className="tr-file-card__name">{file.name}</div>
                  {file.status === 'error' ? (
                    <>
                      <span>上传失败</span>
                      <button type="button" onClick={() => onRetry?.(file)}>
                        重试
                      </button>
                    </>
                  ) : file.status === 'uploading' ? (
                    <span>上传中...</span>
                  ) : (
                    <>
                      <span>
                        {file.fileType?.toUpperCase()} {file.size ? formatFileSize(file.size) : ''}
                      </span>
                      <div className="tr-file-card__actions">
                        {actions.map((action, index) =>
                          action.type === 'download' ? (
                            <a
                              key={index}
                              href={file.url ?? '#'}
                              download={file.name}
                              onClick={(event) => download(event, file)}
                            >
                              {action.label}
                            </a>
                          ) : (
                            <button
                              key={index}
                              type="button"
                              onClick={(event) => {
                                if (action.type === 'preview') openPreview(event, file)
                                else {
                                  action.handler?.(file)
                                  onAction?.({ action, file })
                                }
                              }}
                            >
                              {action.label}
                            </button>
                          ),
                        )}
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      {previewIndex !== null && previewFiles[previewIndex] && (
        <div role="dialog" aria-label="图片预览" className="tr-image-preview">
          <button type="button" aria-label="关闭" onClick={() => setPreviewIndex(null)}>
            关闭
          </button>
          <button
            type="button"
            aria-label="上一张"
            disabled={previewIndex === 0}
            onClick={() => setPreviewIndex(previewIndex - 1)}
          >
            上一张
          </button>
          <img src={imageUrl(previewFiles[previewIndex])} alt={previewFiles[previewIndex].name} />
          <button
            type="button"
            aria-label="下一张"
            disabled={previewIndex === previewFiles.length - 1}
            onClick={() => setPreviewIndex(previewIndex + 1)}
          >
            下一张
          </button>
          {previewFiles.map((file, index) => (
            <button type="button" key={file.id} aria-label={file.name} onClick={() => setPreviewIndex(index)}>
              <img src={imageUrl(file)} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export const TrAttachments = Attachments
