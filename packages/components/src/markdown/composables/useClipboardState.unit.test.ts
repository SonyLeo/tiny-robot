import { effectScope, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useClipboardState } from './useClipboardState'

type FakeTextarea = {
  value: string
  style: Record<string, string>
  setAttribute: ReturnType<typeof vi.fn>
  select: ReturnType<typeof vi.fn>
}

const createDocumentStub = (execCommand: () => boolean | never = () => true) => {
  const children: FakeTextarea[] = []
  const removed: FakeTextarea[] = []
  const body = {
    appendChild: vi.fn((element: FakeTextarea) => {
      children.push(element)
      return element
    }),
    removeChild: vi.fn((element: FakeTextarea) => {
      removed.push(element)
      const index = children.indexOf(element)
      if (index >= 0) children.splice(index, 1)
      return element
    }),
  }
  const documentStub = {
    body,
    createElement: vi.fn(() => ({
      value: '',
      style: {},
      setAttribute: vi.fn(),
      select: vi.fn(),
    })),
    execCommand: vi.fn(execCommand),
  }

  vi.stubGlobal('document', documentStub)
  return { body, children, removed, documentStub }
}

const createClipboardStub = (writeText: (value: string) => Promise<void>) => {
  const clipboard = { writeText: vi.fn(writeText) }
  vi.stubGlobal('navigator', { clipboard })
  return clipboard
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useClipboardState', () => {
  it('does not commit state or schedule a restore after its scope is disposed', async () => {
    vi.useFakeTimers()
    let resolveWrite!: () => void
    createClipboardStub(() => new Promise<void>((resolve) => (resolveWrite = resolve)))
    const scope = effectScope()
    const clipboard = scope.run(() => useClipboardState({ value: 'pending' }))!

    try {
      const pendingCopy = clipboard.copy()

      scope.stop()
      resolveWrite()
      await pendingCopy

      expect(clipboard.state.value).toBe('idle')
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      scope.stop()
    }
  })

  it('does not enter fallback DOM after a rejected clipboard request is disposed', async () => {
    let rejectWrite!: (reason?: unknown) => void
    createClipboardStub(() => new Promise<void>((_, reject) => (rejectWrite = reject)))
    const documentStub = createDocumentStub()
    const scope = effectScope()
    const clipboard = scope.run(() => useClipboardState({ value: 'rejected' }))!

    try {
      const pendingCopy = clipboard.copy()

      scope.stop()
      rejectWrite(new Error('clipboard unavailable'))
      await pendingCopy

      expect(documentStub.body.appendChild).not.toHaveBeenCalled()
      expect(clipboard.state.value).toBe('idle')
    } finally {
      scope.stop()
    }
  })

  it('copies with the textarea fallback when the clipboard API is unavailable', async () => {
    vi.stubGlobal('navigator', {})
    const documentStub = createDocumentStub()
    const scope = effectScope()
    const clipboard = scope.run(() => useClipboardState({ value: 'fallback' }))!

    try {
      await clipboard.copy()

      expect(documentStub.documentStub.execCommand).toHaveBeenCalledWith('copy')
      expect(documentStub.body.appendChild).toHaveBeenCalledTimes(1)
      expect(documentStub.body.removeChild).toHaveBeenCalledTimes(1)
      expect(clipboard.state.value).toBe('copied')
    } finally {
      scope.stop()
    }
  })

  it('uses the textarea fallback when the clipboard API rejects', async () => {
    createClipboardStub(() => Promise.reject(new Error('clipboard unavailable')))
    const documentStub = createDocumentStub()
    const scope = effectScope()
    const clipboard = scope.run(() => useClipboardState({ value: 'rejected' }))!

    try {
      await clipboard.copy()

      expect(documentStub.body.appendChild).toHaveBeenCalledTimes(1)
      expect(documentStub.body.removeChild).toHaveBeenCalledTimes(1)
      expect(clipboard.state.value).toBe('copied')
    } finally {
      scope.stop()
    }
  })

  it('reports an error when the fallback copy command returns false', async () => {
    vi.stubGlobal('navigator', {})
    const documentStub = createDocumentStub(() => false)
    const scope = effectScope()
    const clipboard = scope.run(() => useClipboardState({ value: 'failed fallback' }))!

    try {
      await clipboard.copy()

      expect(documentStub.body.appendChild).toHaveBeenCalledTimes(1)
      expect(documentStub.body.removeChild).toHaveBeenCalledTimes(1)
      expect(documentStub.children).toEqual([])
      expect(clipboard.state.value).toBe('error')
    } finally {
      scope.stop()
    }
  })

  it('always removes fallback textarea when execCommand throws', async () => {
    vi.stubGlobal('navigator', {})
    const documentStub = createDocumentStub(() => {
      throw new Error('execCommand unavailable')
    })
    const scope = effectScope()
    const clipboard = scope.run(() => useClipboardState({ value: 'fallback' }))!

    try {
      await clipboard.copy()

      expect(documentStub.body.appendChild).toHaveBeenCalledTimes(1)
      expect(documentStub.body.removeChild).toHaveBeenCalledTimes(1)
      expect(documentStub.children).toEqual([])
      expect(documentStub.removed).toHaveLength(1)
      expect(clipboard.state.value).toBe('error')
    } finally {
      scope.stop()
    }
  })

  it('does not write to the clipboard when called after its scope is disposed', async () => {
    const clipboardApi = createClipboardStub(() => Promise.resolve())
    const scope = effectScope()
    const clipboard = scope.run(() => useClipboardState({ value: 'disposed' }))!

    try {
      scope.stop()
      await clipboard.copy()

      expect(clipboardApi.writeText).not.toHaveBeenCalled()
      expect(clipboard.state.value).toBe('idle')
    } finally {
      scope.stop()
    }
  })

  it('cancels the previous restore timer when a new copy starts', async () => {
    vi.useFakeTimers()
    const writes: Array<() => void> = []
    createClipboardStub(
      () =>
        new Promise<void>((resolve) => {
          writes.push(resolve)
        }),
    )
    const scope = effectScope()
    const clipboard = scope.run(() => useClipboardState({ value: 'copy' }))!

    try {
      const firstCopy = clipboard.copy()
      writes[0]()
      await firstCopy
      expect(vi.getTimerCount()).toBe(1)

      const secondCopy = clipboard.copy()
      expect(vi.getTimerCount()).toBe(0)
      writes[1]()
      await secondCopy
      expect(vi.getTimerCount()).toBe(1)
    } finally {
      scope.stop()
    }
  })

  it('restores to idle immediately when timeoutMs is zero', async () => {
    vi.useFakeTimers()
    createClipboardStub(() => Promise.resolve())
    const scope = effectScope()
    const clipboard = scope.run(() => useClipboardState({ timeoutMs: 0, value: 'copy' }))!

    try {
      await clipboard.copy()
      expect(clipboard.state.value).toBe('copied')

      vi.advanceTimersByTime(0)
      expect(clipboard.state.value).toBe('idle')
    } finally {
      scope.stop()
    }
  })

  it('lets only the latest overlapping request commit state and own the restore timer', async () => {
    vi.useFakeTimers()
    const writes: Array<{ value: string; resolve: () => void; reject: (reason?: unknown) => void }> = []
    createClipboardStub(
      (value) =>
        new Promise<void>((resolve, reject) => {
          writes.push({ value, resolve, reject })
        }),
    )
    const scope = effectScope()
    const value = ref('first')
    const clipboard = scope.run(() => useClipboardState({ value }))!

    try {
      const firstCopy = clipboard.copy()
      value.value = 'second'
      const secondCopy = clipboard.copy()

      expect(writes.map(({ value: written }) => written)).toEqual(['first', 'second'])
      writes[1].resolve()
      await secondCopy
      expect(clipboard.state.value).toBe('copied')
      expect(vi.getTimerCount()).toBe(1)

      writes[0].reject(new Error('stale request'))
      await firstCopy
      expect(clipboard.state.value).toBe('copied')
      expect(vi.getTimerCount()).toBe(1)

      vi.advanceTimersByTime(1800)
      expect(clipboard.state.value).toBe('idle')
    } finally {
      scope.stop()
    }
  })
})
