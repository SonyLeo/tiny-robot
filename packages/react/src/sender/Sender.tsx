import { EditorContent, useEditor } from '@tiptap/react'
import type { AnyExtension, Editor } from '@tiptap/core'
import {
  canSubmitSender,
  countGraphemes,
  hasSenderContent,
  hasSenderEditorContent,
} from '@opentiny/tiny-robot-core/sender'
import {
  createSenderEditorExtensions,
  handleSenderPlainTextPaste,
  isImeKeyEvent,
  getSenderSubmission,
  getMentions,
  getTextWithTemplates,
  isSenderStructuredPopupActive,
  type StructuredDataItem,
} from '@opentiny/tiny-robot-core/sender/editor'
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type Ref,
} from 'react'
import { useIsomorphicLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { createSenderContentRegistry } from '@opentiny/tiny-robot-core/sender/content'
import { SenderContext, type SenderActionConfig } from './context'
import { DefaultActionButtons, WordCounter } from './actions'
import type { ReactNode } from 'react'

export type SenderMode = 'single' | 'multiple'
export type SenderSubmitType = 'enter' | 'ctrlEnter' | 'shiftEnter'

export interface SenderSubmitExtra {
  externalPayloads?: Array<{ source: string; payload: unknown }>
}

export interface SenderHandle {
  editor: Editor | null
  submit: () => boolean
  clear: () => void
  cancel: () => void
  focus: () => void
  blur: () => void
  setContent: (content: string) => void
  getContent: () => string
}

export interface SenderProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'onInput' | 'onSubmit' | 'onFocus' | 'onBlur' | 'onChange'
> {
  modelValue?: string
  defaultValue?: string
  mode?: SenderMode
  submitType?: SenderSubmitType
  placeholder?: string
  enterkeyhint?: string
  disabled?: boolean
  loading?: boolean
  maxLength?: number
  clearable?: boolean
  showWordLimit?: boolean
  alwaysShowSubmit?: boolean
  hasExternalContent?: boolean
  stopText?: string
  defaultActions?: { submit?: SenderActionConfig; clear?: SenderActionConfig }
  actionsInline?: ReactNode
  footer?: ReactNode
  footerRight?: ReactNode
  extensions?: AnyExtension[]
  onUpdate?: (value: string) => void
  onChange?: (value: string) => void
  onInput?: (value: string) => void
  onFocus?: (event: FocusEvent) => void
  onBlur?: (event: FocusEvent) => void
  onSubmit?: (text: string, structuredData?: StructuredDataItem[], extra?: SenderSubmitExtra) => void
  onClear?: () => void
  onCancel?: () => void
  editorRef?: Ref<Editor | null>
}

export const Sender = forwardRef<SenderHandle, SenderProps>(function Sender(
  {
    modelValue,
    defaultValue,
    mode = 'single',
    submitType = 'enter',
    placeholder = '请输入内容...',
    enterkeyhint = 'send',
    disabled = false,
    loading = false,
    maxLength,
    clearable = true,
    showWordLimit = false,
    alwaysShowSubmit = true,
    hasExternalContent = false,
    stopText,
    defaultActions,
    actionsInline,
    footer,
    footerRight,
    children,
    extensions,
    onUpdate,
    onChange,
    onInput,
    onFocus,
    onBlur,
    onSubmit,
    onClear,
    onCancel,
    editorRef,
    className,
    ...attrs
  },
  ref,
) {
  const composing = useRef(false)
  const pendingExternal = useRef(false)
  const pendingModelTimer = useRef<ReturnType<typeof setTimeout>>()
  const modelValueRef = useRef(modelValue)
  const submitRef = useRef<() => boolean>(() => false)
  const callbacks = useRef({ onUpdate, onChange, onInput, onFocus, onBlur, onSubmit, onClear, onCancel })
  const modeRef = useRef(mode)
  const submitTypeRef = useRef(submitType)
  const enterkeyhintRef = useRef(enterkeyhint)
  const placeholderRef = useRef(placeholder)
  const [contentVersion, setContentVersion] = useState(0)
  const [registry] = useState(createSenderContentRegistry)
  const [registryVersion, setRegistryVersion] = useState(0)
  useIsomorphicLayoutEffect(() => registry.subscribe(() => setRegistryVersion((version) => version + 1)), [registry])
  const [currentMode, setCurrentMode] = useState(mode)
  useIsomorphicLayoutEffect(() => {
    callbacks.current = { onUpdate, onChange, onInput, onFocus, onBlur, onSubmit, onClear, onCancel }
    modelValueRef.current = modelValue
    submitTypeRef.current = submitType
    enterkeyhintRef.current = enterkeyhint
    placeholderRef.current = placeholder
  }, [
    onUpdate,
    onChange,
    onInput,
    onFocus,
    onBlur,
    onSubmit,
    onClear,
    onCancel,
    modelValue,
    mode,
    submitType,
    enterkeyhint,
    placeholder,
  ])
  useIsomorphicLayoutEffect(() => {
    modeRef.current = currentMode
  }, [currentMode])
  useEffect(() => setCurrentMode(mode), [mode])

  const baseExtensions = useMemo<AnyExtension[]>(
    () => createSenderEditorExtensions({ placeholder: () => placeholderRef.current, extensions }),
    [],
  )

  const applyExternalValue = useCallback((editor: Editor, value: string | undefined) => {
    if (editor.isDestroyed) return
    if (composing.current || editor.view.composing || pendingModelTimer.current !== undefined) {
      pendingExternal.current = true
      return
    }
    if (value !== editor.getText({ blockSeparator: String.fromCharCode(10) })) {
      editor.commands.setContent(value ?? '', { emitUpdate: false })
      setContentVersion((version) => version + 1)
    }
  }, [])

  const editor = useEditor(
    {
      immediatelyRender: false,
      content: modelValue ?? defaultValue ?? '',
      extensions: baseExtensions,
      editable: !disabled,
      coreExtensionOptions: { clipboardTextSerializer: { blockSeparator: String.fromCharCode(10) } },
      enableContentCheck: false,
      editorProps: {
        attributes: {
          class: 'tr-sender-editor',
          enterkeyhint: enterkeyhintRef.current,
          'aria-disabled': disabled ? 'true' : 'false',
          'aria-multiline': mode === 'multiple' ? 'true' : 'false',
        },
        handleDOMEvents: {
          compositionstart: () => {
            clearTimeout(pendingModelTimer.current)
            pendingModelTimer.current = undefined
            composing.current = true
            return false
          },
          compositionend: () => {
            composing.current = false
            if (pendingExternal.current) {
              clearTimeout(pendingModelTimer.current)
              pendingModelTimer.current = setTimeout(() => {
                pendingModelTimer.current = undefined
                if (!editor || editor.isDestroyed || composing.current || editor.view.composing) return
                pendingExternal.current = false
                applyExternalValue(editor, modelValueRef.current)
              }, 0)
            }
            return false
          },
        },
        handlePaste: (view, event) => {
          return handleSenderPlainTextPaste(view, event, modeRef.current)
        },
        handleKeyDown: (view, event) => {
          if (composing.current || isImeKeyEvent(event, view)) return false
          if (editor && isSenderStructuredPopupActive(editor)) return false
          if (event.key !== 'Enter') return false
          const hasModifier = event.ctrlKey || event.metaKey
          const shouldSubmit =
            (submitTypeRef.current === 'enter' && !event.shiftKey && !hasModifier) ||
            (submitTypeRef.current === 'ctrlEnter' && hasModifier && !event.shiftKey) ||
            (submitTypeRef.current === 'shiftEnter' && event.shiftKey && !hasModifier)
          if (shouldSubmit) {
            event.preventDefault()
            submitRef.current()
            return true
          }
          const shouldNewline =
            (submitTypeRef.current === 'enter' && (event.shiftKey || hasModifier)) ||
            ((submitTypeRef.current === 'ctrlEnter' || submitTypeRef.current === 'shiftEnter') &&
              !event.shiftKey &&
              !hasModifier)
          if (!shouldNewline) return false
          event.preventDefault()
          if (modeRef.current === 'single') setCurrentMode('multiple')
          editor?.commands.splitBlock()
          return true
        },
      },
      onUpdate: ({ editor: instance }) => {
        const value = instance.getText({ blockSeparator: String.fromCharCode(10) })
        setContentVersion((version) => version + 1)
        callbacks.current.onUpdate?.(value)
        callbacks.current.onChange?.(value)
        callbacks.current.onInput?.(value)
      },
      onFocus: ({ event }) => callbacks.current.onFocus?.(event as FocusEvent),
      onBlur: ({ event }) => callbacks.current.onBlur?.(event as FocusEvent),
    },
    [],
  )

  const canSubmitNow = useCallback(() => {
    if (!editor || editor.isDestroyed || disabled || loading) return false
    const text = getTextWithTemplates(editor)
    return canSubmitSender({
      hasEditorContent: hasSenderEditorContent(text, !text.trim() && getMentions(editor).length > 0),
      hasRegisteredContent: registry.hasContent(),
      hasExternalContent,
      characterCount: maxLength ? countGraphemes(text) : 0,
      maxLength,
      disabled,
      loading,
      submitDisabled: !!defaultActions?.submit?.disabled,
    })
  }, [disabled, editor, loading, maxLength, hasExternalContent, defaultActions, registry])

  const submit = useCallback(() => {
    if (!canSubmitNow()) return false
    if (!editor || editor.isDestroyed) return false
    const { text, structuredData } = getSenderSubmission(editor)
    const externalPayloads = registry.getPayloads()
    if (externalPayloads.length) callbacks.current.onSubmit?.(text, structuredData, { externalPayloads })
    else if (structuredData) callbacks.current.onSubmit?.(text, structuredData)
    else callbacks.current.onSubmit?.(text)
    return true
  }, [canSubmitNow, editor, registry])
  useIsomorphicLayoutEffect(() => {
    submitRef.current = submit
  }, [submit])

  useEffect(() => {
    if (!editor) return
    editor.setEditable(!disabled, false)
    editor.view.dom.setAttribute('aria-disabled', disabled ? 'true' : 'false')
    editor.view.dom.setAttribute('enterkeyhint', enterkeyhint)
    editor.view.dom.setAttribute('data-mode', currentMode)
    editor.view.dom.setAttribute('aria-multiline', currentMode === 'multiple' ? 'true' : 'false')
    editor.view.dispatch(editor.state.tr)
  }, [disabled, editor, enterkeyhint, currentMode])

  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr)
  }, [editor, placeholder])

  useEffect(
    () => () => {
      clearTimeout(pendingModelTimer.current)
      pendingModelTimer.current = undefined
      pendingExternal.current = false
    },
    [],
  )

  useEffect(() => {
    if (!editor || modelValue === undefined) return
    applyExternalValue(editor, modelValue)
  }, [applyExternalValue, editor, modelValue])

  const clear = useCallback(() => {
    if (!editor || editor.isDestroyed || disabled) return
    editor.commands.clearContent()
    callbacks.current.onClear?.()
    queueMicrotask(() => {
      if (!editor.isDestroyed) editor.commands.focus()
    })
  }, [disabled, editor])

  const cancel = useCallback(() => callbacks.current.onCancel?.(), [])
  const canSubmit = useMemo(() => canSubmitNow(), [canSubmitNow, contentVersion, registryVersion])
  const handle: SenderHandle = useMemo(
    () => ({
      editor,
      submit,
      clear,
      cancel,
      focus: () => editor?.commands.focus(),
      blur: () => editor?.commands.blur(),
      setContent: (content) => editor?.commands.setContent(content),
      getContent: () => editor?.getText({ blockSeparator: String.fromCharCode(10) }) ?? '',
    }),
    [cancel, clear, editor, submit],
  )

  useImperativeHandle(ref, () => handle, [handle])
  useImperativeHandle(editorRef, () => editor, [editor])

  const editorText = editor ? getTextWithTemplates(editor) : ''
  const hasContent = editor
    ? hasSenderContent({
        hasEditorContent: hasSenderEditorContent(editorText, !editorText.trim() && getMentions(editor).length > 0),
        hasRegisteredContent: registry.hasContent(),
        hasExternalContent,
      })
    : false
  const editorContent = editor
    ? hasSenderEditorContent(editorText, !editorText.trim() && getMentions(editor).length > 0)
    : false
  const context = {
    editor,
    disabled,
    loading,
    canSubmit,
    hasContent,
    hasEditorContent: editorContent,
    characterCount: countGraphemes(editorText),
    maxLength,
    clearable,
    showWordLimit,
    alwaysShowSubmit,
    stopText,
    defaultActions,
    submit,
    clear,
    cancel,
    registerContent: registry.registerContent,
    notifyContent: registry.notify,
  }
  return (
    <SenderContext.Provider value={context}>
      <div
        {...attrs}
        className={[
          'tr-sender',
          'tr-sender-native',
          currentMode === 'multiple' && 'is-multiple',
          disabled && 'is-disabled',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <EditorContent editor={editor} data-testid="sender-editor-content" />
        {children}
        <DefaultActionButtons prepend={actionsInline} />
        {maxLength ? <WordCounter /> : null}
        {currentMode === 'multiple' && (
          <>
            {footer}
            {footerRight}
          </>
        )}
      </div>
    </SenderContext.Provider>
  )
})

export type TrSenderProps = SenderProps
export const TrSender = Sender
