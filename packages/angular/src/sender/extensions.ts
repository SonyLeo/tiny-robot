import {
  BaseMention,
  BaseSuggestion,
  BaseTemplate,
  type MentionItem,
  type SenderMentionOptions,
  type SenderSuggestionItem,
  type SenderSuggestionOptions,
  type SenderTemplateOptions,
  type TemplateItem,
} from '@opentiny/tiny-robot-core/sender/editor'

export const Mention = BaseMention
export const Suggestion = BaseSuggestion
export const Template = BaseTemplate

export function mention(
  items: MentionItem[],
  char = '@',
  options: Partial<Omit<SenderMentionOptions, 'items' | 'char'>> = {},
) {
  return Mention.configure({ ...options, items, char })
}
export function suggestion(
  items: SenderSuggestionItem[],
  options: Partial<Omit<SenderSuggestionOptions, 'items'>> & { popupWidth?: number | string } = {},
) {
  return Suggestion.configure({ ...options, items })
}
export function template(_items: TemplateItem[], options: SenderTemplateOptions = {}) {
  return Template.configure(options)
}
