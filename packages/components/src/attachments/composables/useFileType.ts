import { computed, type Component, type ComputedRef } from 'vue'
import type { FileType, BaseFileType, FileTypeMatcher } from '../index.type'
import {
  detectFileType as detectSharedFileType,
  formatFileSize,
  generateAttachmentId,
  normalizeAttachments as normalizeSharedAttachments,
} from '@opentiny/tiny-robot-core/attachments'
import {
  IconFileImage,
  IconFilePdf,
  IconFileWord,
  IconFileExcel,
  IconFilePpt,
  IconFileFolder,
  IconFileOther,
} from '@opentiny/tiny-robot-svgs'

const DefaultIcons: Record<BaseFileType, Component> = {
  image: IconFileImage,
  pdf: IconFilePdf,
  word: IconFileWord,
  excel: IconFileExcel,
  ppt: IconFilePpt,
  folder: IconFileFolder,
  other: IconFileOther,
}

interface UseFileTypeOptions {
  customIcons?: Record<string, Component>
  fileMatchers?: FileTypeMatcher[]
}

export function useFileType(options: UseFileTypeOptions = {}) {
  const { customIcons, fileMatchers } = options
  const getIconComponent = (fileType: FileType = 'other'): ComputedRef<Component> =>
    computed(() => {
      if (customIcons?.[fileType]) return customIcons[fileType]
      const matcher = fileMatchers?.find((entry) => entry.type === fileType)
      return matcher?.icon || DefaultIcons[fileType as BaseFileType] || DefaultIcons.other
    })
  return {
    detectFileType: (file: File | string) => detectSharedFileType(file, fileMatchers),
    generateID: generateAttachmentId,
    formatFileSize,
    normalizeAttachments: (items: Parameters<typeof normalizeSharedAttachments>[0]) =>
      normalizeSharedAttachments(items, { fileMatchers }),
    getIconComponent,
  }
}
