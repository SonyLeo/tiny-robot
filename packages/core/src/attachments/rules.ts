import { getStringDetectionCandidates, getUrlDisplayName } from './utils'

export type BaseFileType = 'image' | 'pdf' | 'word' | 'excel' | 'ppt' | 'folder' | 'other'
export interface BaseAttachment {
  id?: string
  name?: string
  status?: 'uploading' | 'success' | 'error'
  fileType?: string
  message?: string
}
export type Attachment = BaseAttachment &
  ({ url: string; size?: number; rawFile?: File } | { rawFile: File; size?: number; url?: string })
export interface FileTypeMatcher {
  type: string
  matcher: (file: File | string) => boolean
}
const defaultMatchers: FileTypeMatcher[] = [
  {
    type: 'image',
    matcher: (f) =>
      typeof f === 'string'
        ? ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(f.split('.').pop()?.toLowerCase() || '')
        : f.type?.startsWith('image/') || false,
  },
  {
    type: 'pdf',
    matcher: (f) => (typeof f === 'string' ? f.toLowerCase().endsWith('.pdf') : f.type === 'application/pdf'),
  },
  {
    type: 'word',
    matcher: (f) =>
      typeof f === 'string'
        ? ['doc', 'docx'].includes(f.split('.').pop()?.toLowerCase() || '')
        : ['application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(
            f.type,
          ),
  },
  {
    type: 'excel',
    matcher: (f) =>
      typeof f === 'string'
        ? ['xls', 'xlsx'].includes(f.split('.').pop()?.toLowerCase() || '')
        : ['application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'].includes(
            f.type,
          ),
  },
  {
    type: 'ppt',
    matcher: (f) =>
      typeof f === 'string'
        ? ['ppt', 'pptx'].includes(f.split('.').pop()?.toLowerCase() || '')
        : [
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          ].includes(f.type),
  },
  { type: 'folder', matcher: (f) => typeof f === 'string' && f.toLowerCase().endsWith('folder') },
]
export function detectFileType(file: File | string, customMatchers: readonly FileTypeMatcher[] = []): string {
  const candidates = typeof file === 'string' ? getStringDetectionCandidates(file) : []
  for (const matcher of [...customMatchers, ...defaultMatchers]) {
    if (typeof file === 'string' ? candidates.some((candidate) => matcher.matcher(candidate)) : matcher.matcher(file))
      return matcher.type
  }
  return 'other'
}
export function generateAttachmentId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}
export function formatFileSize(size: number): string {
  if (size < 1024) return size + ' B'
  if (size < 1024 * 1024) return (size / 1024).toFixed(2) + ' KB'
  return (size / (1024 * 1024)).toFixed(2) + ' MB'
}
export function normalizeAttachments(
  items: readonly Partial<Attachment>[],
  options: { fileMatchers?: readonly FileTypeMatcher[]; isFile?: (file: unknown) => file is File } = {},
): Attachment[] {
  const isFile =
    options.isFile ?? ((file: unknown): file is File => typeof File !== 'undefined' && file instanceof File)
  const output: Attachment[] = []
  for (const item of items) {
    const rawFile = item.rawFile
    const hasRawFile = isFile(rawFile)
    if (!hasRawFile && !(typeof item.url === 'string' && item.url)) continue
    const common = {
      id: item.id || generateAttachmentId(),
      name: item.name || '',
      status: item.status || ('success' as const),
      message: item.message || '',
    }
    if (hasRawFile) {
      output.push({
        ...common,
        name: common.name || rawFile.name,
        fileType: item.fileType ?? detectFileType(rawFile, options.fileMatchers),
        rawFile,
        size: item.size ?? rawFile.size,
        url: item.url,
      })
    } else {
      const url = item.url!
      const name = common.name || getUrlDisplayName(url)
      const fromName = detectFileType(name, options.fileMatchers)
      const inferred = fromName === 'other' ? detectFileType(url, options.fileMatchers) : fromName
      output.push({ ...common, name, fileType: item.fileType ?? inferred, size: item.size, url })
    }
  }
  return output
}
export function validateUploadFiles<T extends { name: string; size: number }>(
  files: readonly T[],
  options: { maxCount?: number; maxSize?: number },
): { error: Error; files?: T[] } | undefined {
  if (options.maxCount && files.length > options.maxCount)
    return { error: new Error(`最多只能选择 ${options.maxCount} 个文件`) }
  if (options.maxSize) {
    const oversized = files.filter((file) => file.size > options.maxSize! * 1024 * 1024)
    if (oversized.length)
      return {
        error: new Error(`以下文件超过 ${options.maxSize}MB 限制: ${oversized.map((file) => file.name).join(', ')}`),
        files: oversized,
      }
  }
}
