export function generateAttachmentId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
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
