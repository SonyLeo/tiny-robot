import type { Editor } from '@tiptap/core'
import { getMentionStructuredData, getTextWithMentions } from './mention-utils'
import {
  getCombinedStructuredData,
  getTemplateStructuredData,
  getTextFromStructuredData,
  getTextWithTemplates,
} from './template-utils'
import { MentionPluginKey } from './mention-plugin'
import { SuggestionPluginKey } from './suggestion-plugin'
import { TemplateSelectDropdownPluginKey } from './select-plugins'
import type { StructuredDataItem } from './types'

export function getSenderSubmission(editor: Editor): { text: string; structuredData?: StructuredDataItem[] } {
  const extensions = editor.extensionManager.extensions
  const template = extensions.some((extension) => extension.name === 'template')
  const mention = extensions.find((extension) => extension.name === 'mention')
  let items: StructuredDataItem[] = []
  let text = ''
  if (template) {
    items = mention ? getCombinedStructuredData(editor) : getTemplateStructuredData(editor)
    text = mention ? getTextFromStructuredData(items, mention.options.char || '@') : getTextWithTemplates(editor)
  } else if (mention) {
    items = getMentionStructuredData(editor)
    text = getTextWithMentions(editor)
  }
  if (!template && !mention) text = editor.getText({ blockSeparator: '\n' })
  return { text, structuredData: items.length ? items : undefined }
}
export function isSenderStructuredPopupActive(editor: Editor): boolean {
  return Boolean(
    MentionPluginKey.getState(editor.state)?.active ||
    SuggestionPluginKey.getState(editor.state)?.active ||
    TemplateSelectDropdownPluginKey.getState(editor.state)?.isOpen,
  )
}
