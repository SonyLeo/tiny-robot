import { Extension } from '@tiptap/core'
import { BaseTemplateBlock } from './template-block'
import { BaseTemplateSelect } from './template-select'
import { templateCommands } from './template-commands'
import { createSenderSuggestionPlugin } from './suggestion-plugin'
import type { SenderSuggestionOptions, SenderTemplateOptions } from './types'

export const BaseTemplate = Extension.create<SenderTemplateOptions>({
  name: 'template',
  addOptions() {
    return {}
  },
  addExtensions() {
    return [
      (this.options.blockExtension ?? BaseTemplateBlock).configure(this.options),
      (this.options.selectExtension ?? BaseTemplateSelect).configure(this.options),
    ]
  },
  addCommands() {
    return templateCommands
  },
})
export const BaseSuggestion = Extension.create<SenderSuggestionOptions>({
  name: 'suggestion',
  addOptions() {
    return { items: [], activeSuggestionKeys: ['Enter'], showAutoComplete: true }
  },
  addProseMirrorPlugins() {
    return [
      createSenderSuggestionPlugin({
        ...this.options,
        editor: this.editor,
        items: () => (typeof this.options.items === 'function' ? this.options.items() : (this.options.items ?? [])),
      }),
    ]
  },
})
