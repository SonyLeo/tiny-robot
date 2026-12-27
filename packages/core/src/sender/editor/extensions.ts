import { type AnyExtension } from '@tiptap/core'
import { CharacterCount } from '@tiptap/extension-character-count'
import { Document } from '@tiptap/extension-document'
import { History } from '@tiptap/extension-history'
import { Paragraph } from '@tiptap/extension-paragraph'
import { Placeholder } from '@tiptap/extension-placeholder'
import { Text } from '@tiptap/extension-text'
import { countGraphemes } from '../rules'
import { ImeGuard } from './ime'
import type { SenderEditorExtensionOptions } from './types'

export function createSenderEditorExtensions(options: SenderEditorExtensionOptions = {}): AnyExtension[] {
  const extensions: AnyExtension[] = [
    Document,
    Paragraph,
    Text,
    History,
    ImeGuard,
    Placeholder.configure({ placeholder: options.placeholder ?? '请输入内容...' }),
    CharacterCount.configure({
      mode: 'textSize',
      textCounter: options.countGraphemes ?? countGraphemes,
    }),
  ]

  if (options.extensions?.length) extensions.push(...options.extensions)
  return extensions
}
