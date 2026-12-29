export { TrSenderComponent } from './tr-sender.component'
export type { SenderMode, SenderSubmitType } from './tr-sender.component'
export { Mention, Suggestion, Template, mention, suggestion, template } from './extensions'
export * from './actions'
export * from './attachments'
export * from './voice'
export { SENDER_CONTEXT } from './context'
export type { SenderActionContext, SenderActionConfig } from './context'
export type { Attachment } from '@opentiny/tiny-robot-core/attachments'
export type { FileTypeMatcher } from '../attachments/attachments.component'
export type { SpeechCallbacks, SpeechHandler, SpeechConfig, SpeechState } from '@opentiny/tiny-robot-core/sender/speech'
export type {
  MentionItem,
  SenderSuggestionItem,
  TemplateItem,
  StructuredDataItem,
} from '@opentiny/tiny-robot-core/sender/editor'
