// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/core'
import { createSenderContentRegistry, hasPayloadContent } from '../src/sender/content'
import {
  detectFileType,
  formatFileSize,
  getStringDetectionCandidates,
  getUrlDisplayName,
  normalizeAttachments,
  validateUploadFiles,
} from '../src/attachments'
import { createSenderEditorExtensions, createSpeechEditorSession } from '../src/sender/editor'
import {
  createSpeechSessionController,
  WebSpeechHandler,
  type SpeechCallbacks,
  type SpeechHandler,
} from '../src/sender/speech'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Sender content registry', () => {
  it.each([
    [null, false],
    [undefined, false],
    ['', false],
    ['  ', false],
    [' x ', true],
    [0, true],
    [NaN, false],
    [Infinity, false],
    [[], false],
    [[1], true],
    [{}, false],
    [{ x: 1 }, true],
    [false, false],
    [true, true],
  ])('detects payload %j', (payload, expected) => {
    expect(hasPayloadContent(payload)).toBe(expected)
  })
  it('preserves registration order and identity, reads current values and isolates instances', () => {
    const registry = createSenderContentRegistry()
    const other = createSenderContentRegistry()
    const listener = vi.fn()
    const unsubscribe = registry.subscribe(listener)
    let value: unknown = []
    const removeFirst = registry.registerContent('same', () => value)
    const file = new File(['x'], 'x.txt')
    const removeSecond = registry.registerContent('same', [file])
    expect(other.hasContent()).toBe(false)
    expect(registry.getPayloads()).toEqual([{ source: 'same', payload: [file] }])
    value = ' text '
    registry.notify()
    expect(registry.getPayloads()).toEqual([
      { source: 'same', payload: ' text ' },
      { source: 'same', payload: [file] },
    ])
    removeFirst()
    removeFirst()
    expect(registry.hasContent()).toBe(true)
    removeSecond()
    expect(registry.hasContent()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(5)
    unsubscribe()
    registry.dispose()
    registry.notify()
    registry.registerContent('late', true)()
    expect(registry.getPayloads()).toEqual([])
    expect(listener).toHaveBeenCalledTimes(5)
  })
})

describe('attachment data', () => {
  it.each([
    ['a.PNG', 'image'],
    ['a.pdf', 'pdf'],
    ['a.docx', 'word'],
    ['a.xlsx', 'excel'],
    ['a.pptx', 'ppt'],
    ['myfolder', 'folder'],
    ['unknown', 'other'],
    ['https://example.com/view?filename=hello%2Epdf', 'pdf'],
  ])('detects %s as %s', (name, expected) => {
    expect(detectFileType(name)).toBe(expected)
  })
  it('honors custom matcher precedence, MIME detection and URL decoding', () => {
    const pdf = new File(['x'], 'source', { type: 'application/pdf' })
    const custom = [
      { type: 'custom', matcher: (value: File | string) => typeof value === 'string' && value.endsWith('.pdf') },
    ]
    expect(detectFileType('x.pdf', custom)).toBe('custom')
    expect(detectFileType(pdf)).toBe('pdf')
    expect(getUrlDisplayName('/data/a%20b.pdf?x=1')).toBe('a b.pdf')
    expect(getStringDetectionCandidates('https://example.com/?fileName=foo%2Epdf')).toContain('foo.pdf')
  })
  it('normalizes valid inputs and preserves original File, status, size and overrides', () => {
    const raw = new File(['hello'], 'raw.pdf', { type: 'application/pdf' })
    const result = normalizeAttachments([
      {},
      { id: 'raw', rawFile: raw, url: '/alternate', status: 'error', message: 'retry' },
      { id: 'url', url: '/a%20b.png', size: 9 },
      { id: 'type', url: '/file.pdf', name: 'title', fileType: 'custom' },
    ])
    expect(result).toHaveLength(3)
    expect(result[0]).toEqual({
      id: 'raw',
      rawFile: raw,
      url: '/alternate',
      name: 'raw.pdf',
      size: 5,
      fileType: 'pdf',
      status: 'error',
      message: 'retry',
    })
    expect(result[0].rawFile).toBe(raw)
    expect(result[1]).toEqual({
      id: 'url',
      url: '/a%20b.png',
      name: 'a b.png',
      size: 9,
      fileType: 'image',
      status: 'success',
      message: '',
    })
    expect(result[2].fileType).toBe('custom')
    expect(normalizeAttachments([{ url: '/file' }])[0].id).toBeTruthy()
    expect(normalizeAttachments([{ rawFile: raw }], { isFile: (_file: unknown): _file is File => false })).toEqual([])
  })
  it('preserves count-first and all oversized file validation semantics', () => {
    const files = [
      { name: 'a', size: 1024 * 1024 + 1 },
      { name: 'b', size: 2 * 1024 * 1024 },
    ]
    expect(validateUploadFiles(files, { maxCount: 1, maxSize: 1 })?.error.message).toBe('最多只能选择 1 个文件')
    expect(validateUploadFiles(files, { maxSize: 1 })).toEqual({
      error: new Error('以下文件超过 1MB 限制: a, b'),
      files,
    })
    expect(validateUploadFiles(files, { maxSize: 2 })).toBeUndefined()
    expect(formatFileSize(12)).toBe('12 B')
    expect(formatFileSize(1024)).toBe('1.00 KB')
    expect(formatFileSize(1048576)).toBe('1.00 MB')
  })
})

describe('voice editing session', () => {
  it.each([false, true])('protects externally edited documents in replace mode %s', (replace) => {
    const editor = new Editor({ extensions: createSenderEditorExtensions(), content: 'old' })
    const session = createSpeechEditorSession()
    try {
      session.begin(editor, replace)
      session.insert(editor, 'first', { autoInsert: true, customHandler: true })
      expect(editor.getText()).toContain('first')
      editor.commands.setContent('external')
      session.insert(editor, 'second', { autoInsert: true, customHandler: true })
      expect(editor.getText()).toBe('external')
      session.begin(editor, replace)
      session.insert(editor, 'again', { autoInsert: true, customHandler: true })
      expect(editor.getText()).toContain('again')
      session.reset()
      session.insert(editor, 'ignored', { autoInsert: true, customHandler: true })
      expect(editor.getText()).not.toContain('ignored')
    } finally {
      editor.destroy()
    }
  })
  it('accumulates native final segments and spaces correctly; autoInsert false leaves text intact', () => {
    const editor = new Editor({ extensions: createSenderEditorExtensions(), content: 'hello world' })
    const session = createSpeechEditorSession()
    try {
      editor.commands.setTextSelection(6)
      session.begin(editor)
      session.insert(editor, 'new', { autoInsert: true, customHandler: false })
      session.insert(editor, ' words', { autoInsert: true, customHandler: false })
      expect(editor.getText()).toBe('hello new words world')
      session.begin(editor, true)
      session.insert(editor, 'no', { autoInsert: false, customHandler: false })
      expect(editor.getText()).toBe('hello new words world')
    } finally {
      editor.destroy()
    }
  })
})

describe('voice session controller', () => {
  it('handles custom asynchronous stop, final tail, restart and stale callbacks', async () => {
    vi.useFakeTimers()
    const starts: SpeechCallbacks[] = []
    let complete!: () => void
    const handler: SpeechHandler = {
      isSupported: () => true,
      start: (callbacks) => {
        starts.push(callbacks)
        callbacks.onStart()
      },
      stop: () =>
        new Promise<void>((resolve) => {
          complete = resolve
        }),
    }
    const events: string[] = []
    const session = createSpeechSessionController({
      customHandler: handler,
      onFinal: (v) => events.push(v),
      onEnd: () => events.push('end'),
    })
    const state = vi.fn()
    session.subscribe(state)
    session.start()
    expect(session.speechState.isRecording).toBe(true)
    session.start()
    starts[0].onFinal('tail')
    complete()
    await Promise.resolve()
    expect(events).toEqual(['tail', 'end'])
    await vi.advanceTimersByTimeAsync(200)
    expect(starts).toHaveLength(2)
    starts[0].onFinal('stale')
    starts[1].onFinal('new')
    expect(events).toEqual(['tail', 'end', 'new'])
    session.dispose()
    starts[1].onFinal('disposed')
    expect(events).toEqual(['tail', 'end', 'new'])
    expect(state).toHaveBeenCalled()
    session.dispose()
  })
  it('reports unsupported and custom start failures, and permits a later session', () => {
    const onError = vi.fn()
    vi.stubGlobal('window', {})
    const unsupported = createSpeechSessionController({ onError })
    unsupported.start()
    expect(onError).toHaveBeenCalledWith(new Error('语音识别不受支持'))
    unsupported.dispose()
    let fail = true
    const handler: SpeechHandler = {
      isSupported: () => true,
      start: (cb) => {
        if (fail) throw new Error('failure')
        cb.onStart()
      },
      stop: () => {},
    }
    const session = createSpeechSessionController({ customHandler: handler, onError })
    session.start()
    expect(session.speechState.error?.message).toBe('failure')
    fail = false
    session.start()
    expect(session.speechState.isRecording).toBe(true)
    session.stop()
    expect(session.speechState.isRecording).toBe(false)
    session.dispose()
  })
})

describe('Web Speech adapter', () => {
  it('deduplicates final indexes, publishes revised interim, accepts tail until end and cleans handlers', () => {
    class Recognition {
      static current!: Recognition
      continuous = false
      interimResults = false
      lang = ''
      onstart: (() => void) | null = null
      onend: (() => void) | null = null
      onresult: ((event: unknown) => void) | null = null
      onerror: ((event: { error: string }) => void) | null = null
      start = vi.fn()
      stop = vi.fn()
      constructor() {
        Recognition.current = this
      }
    }
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: Recognition })
    const final = vi.fn(),
      interim = vi.fn(),
      end = vi.fn()
    const handler = new WebSpeechHandler({ lang: ' en ', continuous: true })
    handler.start({ onStart: vi.fn(), onFinal: final, onInterim: interim, onEnd: end, onError: vi.fn() })
    expect(Recognition.current.lang).toBe('en')
    expect(Recognition.current.continuous).toBe(true)
    const result = (isFinal: boolean, transcript: string) => ({ isFinal, 0: { transcript } })
    Recognition.current.onresult!({ resultIndex: 0, results: [result(true, 'A'), result(false, 'b')] })
    Recognition.current.onresult!({ resultIndex: 0, results: [result(true, 'A'), result(true, 'B')] })
    expect(final.mock.calls).toEqual([['A'], ['B']])
    expect(interim.mock.calls).toEqual([['Ab'], ['AB']])
    handler.stop()
    handler.stop()
    expect(Recognition.current.stop).toHaveBeenCalledOnce()
    Recognition.current.onend!()
    expect(end).toHaveBeenCalledOnce()
    expect(Recognition.current.onresult).toBeNull()
    handler.dispose()
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition
  })
})
