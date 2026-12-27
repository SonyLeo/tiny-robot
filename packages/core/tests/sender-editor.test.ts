// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { Editor, Extension } from '@tiptap/core'
import { EditorState } from '@tiptap/pm/state'
import { Schema } from '@tiptap/pm/model'
import {
  createSenderEditorExtensions,
  hasCompositionTransaction,
  ImeGuard,
  isImeKeyEvent,
  handleSenderPlainTextPaste,
  normalizeSenderPasteText,
} from '../src/sender/editor'

describe('Sender shared editor layer', () => {
  it('normalizes platform line endings for single-line paste', () => {
    expect(normalizeSenderPasteText('a\r\nb\rc\nd', 'single')).toBe('a b c d')
  })

  it('preserves line breaks for multiline paste', () => {
    expect(normalizeSenderPasteText('a\r\nb\rc\nd', 'multiple')).toBe('a\nb\nc\nd')
  })

  it('creates the shared base extensions before framework extensions', () => {
    const custom = Extension.create({ name: 'sender-custom-extension' })
    const extensions = createSenderEditorExtensions({
      placeholder: 'Write here',
      extensions: [custom],
    })

    expect(extensions.map((extension) => extension.name)).toEqual([
      'doc',
      'paragraph',
      'text',
      'undoRedo',
      'senderImeGuard',
      'placeholder',
      'characterCount',
      'sender-custom-extension',
    ])
    expect(ImeGuard.name).toBe('senderImeGuard')
  })

  it('guards native and legacy composition keys without blocking ordinary Enter', () => {
    expect(isImeKeyEvent({ isComposing: true } as KeyboardEvent)).toBe(true)
    expect(isImeKeyEvent({ keyCode: 229 } as KeyboardEvent)).toBe(true)
    expect(isImeKeyEvent({ keyCode: 13 } as KeyboardEvent)).toBe(false)
  })

  it('detects composition metadata even on later transactions with id zero', () => {
    const schema = new Schema({ nodes: { doc: { content: 'text*' }, text: {} } })
    const state = EditorState.create({ schema })
    expect(hasCompositionTransaction([state.tr])).toBe(false)
    expect(hasCompositionTransaction([state.tr, state.tr.setMeta('composition', 0)])).toBe(true)
  })

  it('inserts clipboard text through the transaction pipeline and ignores empty clipboard data', () => {
    const editor = new Editor({ extensions: createSenderEditorExtensions() })
    try {
      const event = { clipboardData: { getData: vi.fn(() => 'a\r\nb') } } as unknown as ClipboardEvent
      expect(handleSenderPlainTextPaste(editor.view, event, 'single')).toBe(true)
      expect(editor.getText()).toBe('a b')
      expect(event.clipboardData?.getData).toHaveBeenCalledWith('text/plain')
      expect(handleSenderPlainTextPaste(editor.view, {} as ClipboardEvent, 'single')).toBe(false)
      expect(
        handleSenderPlainTextPaste(
          editor.view,
          { clipboardData: { getData: () => '' } } as unknown as ClipboardEvent,
          'single',
        ),
      ).toBe(false)
      expect(editor.getText()).toBe('a b')
    } finally {
      editor.destroy()
    }
  })

  it('blocks the keymap chain only during composition and restores the original view method on destroy', () => {
    const editor = new Editor({ extensions: createSenderEditorExtensions() })
    const view = editor.view
    const wrappedSomeProp = view.someProp
    const handler = vi.fn(() => false)
    view.setProps({ handleKeyDown: handler })
    Object.defineProperty(view, 'composing', { configurable: true, value: true })
    view.someProp('handleKeyDown', (callback) => callback(view, new KeyboardEvent('keydown', { key: 'Backspace' })))
    expect(handler).not.toHaveBeenCalled()
    Object.defineProperty(view, 'composing', { configurable: true, value: false })
    view.someProp('handleKeyDown', (callback) => callback(view, new KeyboardEvent('keydown', { key: 'Enter' })))
    expect(handler).toHaveBeenCalledOnce()
    expect(view.someProp('handleDOMEvents')).toBeDefined()
    editor.destroy()
    expect(view.someProp).not.toBe(wrappedSomeProp)
  })
})
