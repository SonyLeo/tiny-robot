import { describe, expect, it, vi } from 'vitest'
import { countTextGraphemes, splitTextGraphemes } from './grapheme'
import { findOpenMarkdownFence, scanMarkdownFences } from './markdownFenceScanner'
import { createStreamTokenPatch, remapStreamTokenBirths } from './streamTokenPatch'
import { useStreamTokenScheduler } from './useStreamTokenScheduler'

describe('scanMarkdownFences', () => {
  it('returns no ranges for empty or non-fence content', () => {
    expect(scanMarkdownFences('')).toEqual({ fences: [] })
    expect(scanMarkdownFences('plain text without a fence')).toEqual({ fences: [] })
  })

  it('tracks an open fence and preserves source offsets across line endings', () => {
    expect(scanMarkdownFences('  ~~~~ts\r\nvalue\r\n')).toEqual({
      fences: [{ marker: '~', run: 4, start: 0, end: 17, open: true, closed: false }],
      openFence: { marker: '~', run: 4, start: 0, end: 17, open: true, closed: false },
    })
    expect(scanMarkdownFences('~~~\rbody\r~~~\rafter').fences[0]).toMatchObject({
      marker: '~',
      run: 3,
      start: 0,
      end: 12,
      open: false,
      closed: true,
    })
  })

  it('requires the same marker and at least the opening run to close', () => {
    const result = scanMarkdownFences('````ts\nbody\n```\n~~~\n````\nafter')
    expect(result.fences).toEqual([{ marker: '`', run: 4, start: 0, end: 24, open: false, closed: true }])
    expect(result.openFence).toBeUndefined()
  })

  it('accepts only whitespace after a closer and allows tilde info backticks', () => {
    expect(scanMarkdownFences('~~~`info\nbody\n~~~ \t\nafter').openFence).toBeUndefined()
    expect(scanMarkdownFences('```ts\nbody\n``` trailing').openFence).toEqual({
      marker: '`',
      run: 3,
      start: 0,
      end: '```ts\nbody\n``` trailing'.length,
      open: true,
      closed: false,
    })
    expect(scanMarkdownFences('```~`info\nbody\ntext')).toEqual({ fences: [] })
  })

  it('does not interpret fence-like text inside the body as a closer', () => {
    const source = '```ts\nconst value = "``` nope"\n```\nafter'
    expect(scanMarkdownFences(source).fences).toEqual([
      { marker: '`', run: 3, start: 0, end: 34, open: false, closed: true },
    ])
  })

  it('exposes the current open fence through the convenience helper', () => {
    expect(findOpenMarkdownFence('```ts\nconst value = 1')).toMatchObject({
      marker: '`',
      run: 3,
      open: true,
      closed: false,
    })
    expect(findOpenMarkdownFence('```\nbody\n```')).toBeUndefined()
  })
})

describe('createStreamTokenPatch', () => {
  it('represents append, delete, replace and equal segments', () => {
    expect(createStreamTokenPatch('abc', 'abcde')).toMatchObject({
      commonPrefixLength: 3,
      commonSuffixLength: 0,
      preservedGraphemeCount: 3,
      segments: [
        expect.objectContaining({ kind: 'equal', previousText: 'abc', nextText: 'abc' }),
        expect.objectContaining({ kind: 'insert', previousText: '', nextText: 'de' }),
      ],
    })
    expect(createStreamTokenPatch('abcde', 'abc')).toMatchObject({
      segments: [
        expect.objectContaining({ kind: 'equal', previousText: 'abc', nextText: 'abc' }),
        expect.objectContaining({ kind: 'delete', previousText: 'de', nextText: '' }),
      ],
    })
    expect(createStreamTokenPatch('abc', 'axc')).toMatchObject({
      commonPrefixLength: 1,
      commonSuffixLength: 1,
      segments: [
        expect.objectContaining({ kind: 'equal', previousText: 'a', nextText: 'a' }),
        expect.objectContaining({ kind: 'replace', previousText: 'b', nextText: 'x' }),
        expect.objectContaining({ kind: 'equal', previousText: 'c', nextText: 'c' }),
      ],
    })
  })

  it('handles empty and identical input without phantom segments', () => {
    expect(createStreamTokenPatch('', '')).toMatchObject({ segments: [], preservedGraphemeCount: 0 })
    expect(createStreamTokenPatch('same', 'same')).toMatchObject({
      commonPrefixLength: 4,
      commonSuffixLength: 0,
      segments: [expect.objectContaining({ kind: 'equal', previousText: 'same', nextText: 'same' })],
    })
  })

  it('uses grapheme clusters as the patch unit', () => {
    const patch = createStreamTokenPatch('A👩‍💻é', 'A👩‍💻é!')
    expect(patch.previousTokens).toEqual(['A', '👩‍💻', 'é'])
    expect(patch.nextTokens).toEqual(['A', '👩‍💻', 'é', '!'])
    expect(patch.preservedGraphemeCount).toBe(3)
  })
})

describe('remapStreamTokenBirths', () => {
  it('keeps equal births, drops deleted births and creates inserted births', () => {
    const patch = createStreamTokenPatch('abcd', 'abXYd')
    expect(
      remapStreamTokenBirths([10, 20, 30, 40], patch, (startIndex, count) =>
        Array.from({ length: count }, (_, index) => 100 + startIndex + index),
      ),
    ).toEqual([10, 20, 102, 103, 40])
  })

  it('returns no births when the next text is empty', () => {
    const patch = createStreamTokenPatch('abc', '')
    expect(remapStreamTokenBirths([1, 2, 3], patch, () => [99])).toEqual([])
  })
})

describe('splitTextGraphemes', () => {
  it('handles empty, CJK, combining marks, emoji and ZWJ sequences', () => {
    expect(splitTextGraphemes('')).toEqual([])
    expect(splitTextGraphemes('中文')).toEqual(['中', '文'])
    expect(splitTextGraphemes('é')).toEqual(['é'])
    expect(splitTextGraphemes('👩‍💻👍🏽')).toEqual(['👩‍💻', '👍🏽'])
    expect(countTextGraphemes('中文👩‍💻')).toBe(3)
  })

  it('uses the unicode-segmenter fallback when Intl.Segmenter is unavailable', async () => {
    const originalSegmenter = Intl.Segmenter
    Object.defineProperty(Intl, 'Segmenter', { configurable: true, value: undefined })

    try {
      vi.resetModules()
      const { splitTextGraphemes: splitWithFallback } = await import('./grapheme')
      expect(splitWithFallback('é👩‍💻')).toEqual(['é', '👩‍💻'])
    } finally {
      Object.defineProperty(Intl, 'Segmenter', { configurable: true, value: originalSegmenter })
      vi.resetModules()
    }
  })
})

describe('useStreamTokenScheduler', () => {
  const scheduler = useStreamTokenScheduler()
  const schedule = (overrides: Partial<Parameters<typeof scheduler.schedule>[0]> = {}) =>
    scheduler.schedule({
      charDelay: 10,
      currentBirths: [],
      maxLeadMs: 100,
      nextRevision: 1,
      nextText: '',
      nowMs: 1000,
      previousActive: true,
      previousRevision: 1,
      previousText: '',
      ...overrides,
    })

  it('returns idle for empty output and accounts for deleted graphemes', () => {
    expect(
      schedule({
        previousText: 'A👩‍💻',
        currentBirths: [100, 110],
        nextText: '',
      }),
    ).toMatchObject({
      action: 'idle',
      births: [],
      deletedCount: 2,
      insertedCount: 0,
      preservedCount: 0,
      replacedCount: 0,
      reset: false,
      revisionChanged: false,
      segments: [],
    })
  })

  it('resets inactive content and caps every initial birth at max lead', () => {
    const result = schedule({
      previousActive: false,
      nextText: 'abcd',
      nowMs: 100,
      charDelay: 30,
      maxLeadMs: 45,
    })

    expect(result).toMatchObject({
      action: 'reset',
      insertedCount: 4,
      deletedCount: 0,
      reset: true,
      revisionChanged: true,
      segments: [{ kind: 'insert', action: 'reveal', nextStart: 0, nextEnd: 4 }],
    })
    expect(result.births).toEqual([100, 130, 145, 145])
  })

  it('appends new graphemes while preserving existing births', () => {
    const result = schedule({
      previousText: 'ab',
      nextText: 'abcd',
      currentBirths: [900, 950],
      nowMs: 1000,
      charDelay: 10,
      maxLeadMs: 100,
    })

    expect(result).toMatchObject({
      action: 'append',
      insertedCount: 2,
      deletedCount: 0,
      preservedCount: 2,
      replacedCount: 0,
      reset: false,
      revisionChanged: true,
      segments: [
        { kind: 'equal', action: 'preserve', previousEnd: 2, nextEnd: 2 },
        { kind: 'insert', action: 'reveal', nextStart: 2, nextEnd: 4 },
      ],
    })
    expect(result.births).toEqual([900, 950, 1000, 1010])
  })

  it('does not report a revision change when an append is already fully scheduled', () => {
    expect(
      schedule({
        previousText: 'ab',
        nextText: 'abcd',
        currentBirths: [900, 950, 960, 970],
      }),
    ).toMatchObject({
      action: 'append',
      insertedCount: 0,
      preservedCount: 4,
      revisionChanged: false,
      births: [900, 950, 960, 970],
    })
  })

  it('patches a same-revision rewrite and remaps birth times by grapheme', () => {
    const result = schedule({
      previousText: 'ab👩‍💻cd',
      nextText: 'abX👩‍💻d',
      currentBirths: [10, 20, 30, 40, 50],
      nowMs: 1000,
      charDelay: 10,
      maxLeadMs: 100,
    })

    expect(result.action).toBe('patch')
    expect(result.patch).toMatchObject({
      commonPrefixLength: 2,
      commonSuffixLength: 1,
      previousTokens: ['a', 'b', '👩‍💻', 'c', 'd'],
      nextTokens: ['a', 'b', 'X', '👩‍💻', 'd'],
    })
    expect(result.segments.map(({ kind, action }) => ({ kind, action }))).toEqual([
      { kind: 'equal', action: 'preserve' },
      { kind: 'replace', action: 'reveal' },
      { kind: 'equal', action: 'preserve' },
    ])
    expect(result).toMatchObject({
      insertedCount: 0,
      deletedCount: 0,
      preservedCount: 3,
      replacedCount: 2,
      reset: false,
      revisionChanged: true,
    })
    expect(result.births).toEqual([10, 20, 1000, 1010, 50])
  })

  it('summarizes a same-revision deletion patch and drops deleted births', () => {
    const result = schedule({
      previousText: 'abXcd',
      nextText: 'abcd',
      currentBirths: [10, 20, 30, 40, 50],
      nowMs: 1000,
      charDelay: 10,
      maxLeadMs: 100,
    })

    expect(result).toMatchObject({
      action: 'patch',
      insertedCount: 0,
      deletedCount: 1,
      preservedCount: 4,
      replacedCount: 0,
      reset: false,
      revisionChanged: true,
    })
    expect(result.segments.map(({ kind, action }) => ({ kind, action }))).toEqual([
      { kind: 'equal', action: 'preserve' },
      { kind: 'delete', action: 'drop' },
      { kind: 'equal', action: 'preserve' },
    ])
    expect(result.births).toEqual([10, 20, 40, 50])
  })

  it('resets when the revision changes or a rewrite has no safe common boundaries', () => {
    expect(
      schedule({
        previousText: 'abc',
        nextText: 'abcd',
        currentBirths: [10, 20, 30],
        previousRevision: 1,
        nextRevision: 2,
      }),
    ).toMatchObject({ action: 'reset', reset: true, revisionChanged: true, deletedCount: 3, insertedCount: 4 })

    expect(
      schedule({
        previousText: 'abc',
        nextText: 'xyz',
        currentBirths: [10, 20, 30],
      }),
    ).toMatchObject({
      action: 'reset',
      reset: true,
      segments: [{ kind: 'replace', action: 'reveal', previousText: 'abc', nextText: 'xyz' }],
    })
  })

  it('falls back to reset when births do not match the previous token count', () => {
    expect(
      schedule({
        previousText: 'abc',
        nextText: 'aXc',
        currentBirths: [10, 20],
      }),
    ).toMatchObject({ action: 'reset', reset: true, insertedCount: 3, deletedCount: 3 })
  })
})
