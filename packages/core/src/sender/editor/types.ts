import type { AnyExtension } from '@tiptap/core'

export type SenderEditorMode = 'single' | 'multiple'
export type SenderEditorExtension = AnyExtension

export interface SenderEditorExtensionOptions {
  /** Placeholder text or a resolver evaluated by the framework adapter. */
  placeholder?: string | (() => string)
  /** Grapheme counter shared by the Sender word limit and Tiptap CharacterCount. */
  countGraphemes?: (text: string) => number
  /** Framework-specific extensions such as Mention and Template NodeViews. */
  extensions?: AnyExtension[]
}
