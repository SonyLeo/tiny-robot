import type { AnyExtension } from '@tiptap/core'
import type { EditorView } from '@tiptap/pm/view'
import type { PluginView } from '@tiptap/pm/state'

export interface MentionItem {
  id?: string
  label: string
  value: string
  icon?: string
}
export interface MentionAttrs {
  id: string
  label: string
  value?: string
}
export type MentionStructuredItem =
  { type: 'text'; content: string } | { type: 'mention'; content: string; value: string }
export interface SelectOption {
  label: string
  value: string
  data?: string
}
export type TemplateItem =
  | { id?: string; type: 'text'; content: string }
  | { id?: string; type: 'block'; content: string }
  | { id?: string; type: 'select'; content: string; placeholder?: string; options?: SelectOption[]; value?: string }
export interface TemplateAttrs {
  id: string
  content: string
}
export interface TemplateSelectAttrs {
  id: string
  placeholder: string
  options: SelectOption[]
  value?: string
}
export type StructuredDataItem = TemplateItem | MentionStructuredItem
export interface SuggestionTextPart {
  text: string
  isMatch: boolean
}
export type HighlightFunction = (text: string, query: string) => SuggestionTextPart[]
export interface SenderSuggestionItem {
  content: string
  label?: string
  highlights?: string[] | HighlightFunction
  data?: Record<string, unknown>
}
export interface MentionSuggestionState {
  active: boolean
  range: { from: number; to: number } | null
  query: string
  filteredItems: MentionItem[]
  selectedIndex: number
}
export interface SuggestionState {
  active: boolean
  range: { from: number; to: number } | null
  query: string
  filteredSuggestions: SenderSuggestionItem[]
  selectedIndex: number
  autoCompleteText: string
  showTabIndicator: boolean
}
export interface SenderMentionOptions {
  items: MentionItem[] | (() => MentionItem[])
  char: string
  allowSpaces?: boolean
  HTMLAttributes?: Record<string, unknown>
  view?: (view: EditorView) => PluginView
}
export interface SenderSuggestionOptions {
  items?: SenderSuggestionItem[] | (() => SenderSuggestionItem[])
  activeSuggestionKeys?: string[]
  showAutoComplete?: boolean
  filterFn?: (items: SenderSuggestionItem[], query: string) => SenderSuggestionItem[]
  onSelect?: (item: SenderSuggestionItem) => void | false
  view?: (view: EditorView) => PluginView
}
export interface SenderTemplateOptions {
  HTMLAttributes?: Record<string, unknown>
  blockExtension?: AnyExtension
  selectExtension?: AnyExtension
}
declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    mention: {
      insertMention: (attrs: Partial<MentionAttrs>) => ReturnType
      deleteMention: (id: string) => ReturnType
    }
    template: {
      setTemplateData: (items: TemplateItem[]) => ReturnType
      insertTemplate: (attrs: Partial<TemplateAttrs>) => ReturnType
      focusFirstTemplate: () => ReturnType
      insertTemplateSelect: (attrs: Partial<TemplateSelectAttrs>) => ReturnType
    }
  }
}
