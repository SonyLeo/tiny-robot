import { describe, expect, it, vi } from 'vitest'
import { countTextGraphemes, splitTextGraphemes } from './grapheme'
import { findOpenMarkdownFence, scanMarkdownFences } from './markdownFenceScanner'
import { createStreamTokenPatch, remapStreamTokenBirths } from './streamTokenPatch'
import { splitMarkdownTail } from './useMarkdownSmoother'
import { resolveIncompleteMarkdown } from './useIncompleteMarkdown'
import { resolveMarkdownStreamState, resolveStreamingConfig } from './useMarkdownStreamState'
import { useStreamTokenScheduler } from './useStreamTokenScheduler'
import { markdownItAdapter } from '../parser/markdownItAdapter'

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

describe('resolveStreamingConfig', () => {
  it('resolves boolean and empty values with stable defaults', () => {
    expect(resolveStreamingConfig(undefined)).toMatchObject({
      enabled: false,
      active: true,
      showTail: true,
      showCursor: true,
      smoothingChars: 32,
      mode: 'basic',
      preset: 'balanced',
      profile: undefined,
    })
    expect(resolveStreamingConfig(false)).toMatchObject({ enabled: false, active: false, smoothingChars: 32 })
    expect(resolveStreamingConfig(true)).toMatchObject({ enabled: true, active: true, smoothingChars: 32 })
  })

  it('clamps smoothing and preserves explicit stream options', () => {
    expect(
      resolveStreamingConfig({
        enabled: true,
        active: false,
        showTail: false,
        showCursor: false,
        smoothingChars: 2,
        mode: 'animated',
        preset: 'silky',
        profile: { enabled: true, label: 'unit', maxEvents: 5 },
      }),
    ).toEqual({
      enabled: true,
      active: false,
      showTail: false,
      showCursor: false,
      smoothingChars: 8,
      mode: 'animated',
      preset: 'silky',
      profile: { enabled: true, label: 'unit', maxEvents: 5 },
    })
  })
})

describe('resolveIncompleteMarkdown', () => {
  it('identifies incomplete fences, links, images and tables at their line starts', () => {
    expect(resolveIncompleteMarkdown('before\n```ts\nconst value = 1')).toEqual({
      holdIndex: 7,
      kind: 'code',
      reason: 'code-fence',
    })
    expect(resolveIncompleteMarkdown('before\n[answer')).toEqual({ holdIndex: 7, kind: 'link', reason: 'link' })
    expect(resolveIncompleteMarkdown('before\n![image')).toEqual({ holdIndex: 7, kind: 'image', reason: 'image' })
    expect(resolveIncompleteMarkdown('| name |\n| --- |\n| value |')).toEqual({
      holdIndex: 17,
      kind: 'table',
      reason: 'table',
    })
    expect(resolveIncompleteMarkdown('| name |\n| --- |')).toEqual({ holdIndex: 0, kind: 'table', reason: 'table' })
  })

  it('does not hold completed structures or task markers as links', () => {
    expect(resolveIncompleteMarkdown('before\n[answer](https://example.com)')).toBeUndefined()
    expect(resolveIncompleteMarkdown('before\n![image](image.png)')).toBeUndefined()
    expect(resolveIncompleteMarkdown('- [ ] pending')).toBeUndefined()
    expect(resolveIncompleteMarkdown('plain paragraph')).toBeUndefined()
  })
})

describe('splitMarkdownTail', () => {
  it('keeps short and newline-terminated input source exact', () => {
    expect(splitMarkdownTail('short', 32)).toEqual({ stableContent: '', tailContent: 'short' })
    expect(splitMarkdownTail('first line\n', 8)).toEqual({ stableContent: 'first line\n', tailContent: '' })
  })

  it('moves a recent punctuation or whitespace boundary into stable content', () => {
    const punctuation = splitMarkdownTail('A complete sentence. A trailing response', 8)
    expect(punctuation.stableContent).toContain('A complete sentence.')
    expect(punctuation.stableContent + punctuation.tailContent).toBe('A complete sentence. A trailing response')
    expect(punctuation.tailContent.length).toBeLessThanOrEqual(24)

    const whitespace = splitMarkdownTail('word boundary followed by a long tail', 8)
    expect(whitespace.stableContent + whitespace.tailContent).toBe('word boundary followed by a long tail')
    expect(whitespace.stableContent.endsWith(' ')).toBe(false)
  })

  it('keeps a code fence together when a smoothing boundary falls inside it', () => {
    const source = 'intro\n```ts\nconst value = 1\n```\nafter content'
    const result = splitMarkdownTail(source, 8)
    expect(result.stableContent + result.tailContent).toBe(source)
    expect(result.stableContent).toContain('```ts\nconst value = 1\n```\n')
    expect(result.tailContent).toBe('after content')
  })
})

describe('resolveMarkdownStreamState', () => {
  it('finalizes disabled or inactive content without rewriting the source', () => {
    const content = 'before\n[unfinished link'
    expect(resolveMarkdownStreamState(content, resolveStreamingConfig(false))).toEqual({
      stableContent: content,
      tailContent: '',
      tailKind: 'text',
      showCursor: false,
      active: false,
    })
    expect(resolveMarkdownStreamState(content, resolveStreamingConfig({ enabled: true, active: false }))).toMatchObject(
      { stableContent: content, tailContent: '', tailKind: 'text', showCursor: false, active: false },
    )
  })

  it('holds incomplete source and preserves stable-plus-tail reconstruction', () => {
    const content = 'before\n[unfinished link'
    const result = resolveMarkdownStreamState(content, resolveStreamingConfig({ enabled: true, smoothingChars: 8 }))
    expect(result).toEqual({
      stableContent: 'before\n',
      tailContent: '[unfinished link',
      tailKind: 'link',
      showCursor: true,
      active: true,
    })
    expect(result.stableContent + result.tailContent).toBe(content)
  })

  it('can hide the tail while retaining active state and exact stable content', () => {
    const content = 'before\n[unfinished link'
    const result = resolveMarkdownStreamState(
      content,
      resolveStreamingConfig({ enabled: true, showTail: false, showCursor: true }),
    )
    expect(result).toMatchObject({
      stableContent: 'before\n',
      tailContent: '',
      tailKind: 'link',
      showCursor: false,
      active: true,
    })
  })

  it('uses the smoother for complete content and respects cursor visibility', () => {
    const content = 'A complete paragraph with enough content to smooth.'
    const hiddenCursor = resolveMarkdownStreamState(
      content,
      resolveStreamingConfig({ enabled: true, showCursor: false, smoothingChars: 8 }),
    )
    expect(hiddenCursor.stableContent + hiddenCursor.tailContent).toBe(content)
    expect(hiddenCursor.tailKind).toBe('text')
    expect(hiddenCursor.showCursor).toBe(false)
    expect(hiddenCursor.active).toBe(true)
  })
})

describe('stream prefix invariants', () => {
  const prefixFixtures = [
    '',
    '中文与 emoji 👩‍💻\n',
    '```ts\r\nconst value = 1\r\n```\r\nafter',
    '~~~md\n中文 👩‍💻\n~~~\n下一段',
    '前文\n[链接](https://example.com)\n![图片](image.png)',
  ]

  it('preserves every JavaScript slice and finalizes each prefix without rewriting source', () => {
    const active = resolveStreamingConfig({ enabled: true, active: true, showTail: true, smoothingChars: 8 })

    for (const fixture of prefixFixtures) {
      for (let end = 0; end <= fixture.length; end += 1) {
        const prefix = fixture.slice(0, end)
        const state = resolveMarkdownStreamState(prefix, active)
        expect(state.stableContent + state.tailContent, `${JSON.stringify(fixture)} @ ${end}`).toBe(prefix)

        const finalized = resolveMarkdownStreamState(prefix, { ...active, active: false })
        expect(finalized.stableContent, `${JSON.stringify(fixture)} finalized @ ${end}`).toBe(prefix)
        expect(finalized.tailContent).toBe('')
        expect(finalized.active).toBe(false)
      }
    }
  })

  it('converges a seeded mixed document to the same adapter nodes as one-shot parsing', async () => {
    const seed = 0x5eed
    const source = [
      '# 标题 👩‍💻',
      '',
      '一段中文文本，包含 **强调**、`inline` 和 [链接](https://example.com)。',
      '',
      '```typescript',
      'const answer = 42',
      '```',
      '',
      '| 名称 | 值 |',
      '| --- | ---: |',
      '| seed | 2026 |',
      '',
      '结尾。',
    ].join('\n')
    const config = resolveStreamingConfig({ enabled: true, active: true, showTail: true, smoothingChars: 8 })
    let random = seed
    let offset = 0
    let finalState = resolveMarkdownStreamState('', config)

    while (offset < source.length) {
      random = (random * 1664525 + 1013904223) >>> 0
      const chunkSize = 1 + (random % 13)
      offset = Math.min(source.length, offset + chunkSize)
      const prefix = source.slice(0, offset)
      finalState = resolveMarkdownStreamState(prefix, config)
      expect(finalState.stableContent + finalState.tailContent, `seed=${seed} offset=${offset}`).toBe(prefix)
    }

    const finalized = resolveMarkdownStreamState(source, { ...config, active: false })
    const [expectedNodes, actualNodes] = await Promise.all([
      markdownItAdapter.parse(source),
      markdownItAdapter.parse(finalized.stableContent),
    ])
    expect(finalState.stableContent + finalState.tailContent).toBe(source)
    expect(finalized.stableContent).toBe(source)
    expect(actualNodes).toEqual(expectedNodes)
  })
})

describe('stream hold edge cases', () => {
  it('handles empty input, open-fence smoothing and completed table boundaries', () => {
    const config = resolveStreamingConfig({ enabled: true, smoothingChars: 8 })
    expect(resolveMarkdownStreamState('', config)).toMatchObject({
      stableContent: '',
      tailContent: '',
      tailKind: 'text',
      showCursor: false,
      active: true,
    })

    const openFence = 'intro\n```ts\nconst value = 1\nmore content'
    const smoothed = splitMarkdownTail(openFence, 8)
    expect(smoothed.stableContent + smoothed.tailContent).toBe(openFence)
    expect(smoothed.stableContent).toBe('intro\n')

    const completedTable = '| name |\n| --- |\n| value |\n\nnext paragraph'
    expect(resolveIncompleteMarkdown(completedTable)).toBeUndefined()
    const completedTableState = resolveMarkdownStreamState(completedTable, config)
    expect(completedTableState.stableContent + completedTableState.tailContent).toBe(completedTable)
    expect(completedTableState.tailKind).toBe('text')
  })

  it('holds link and image targets and prioritizes an earlier code-fence candidate', () => {
    expect(resolveIncompleteMarkdown('before\n[link](https://example')).toMatchObject({ kind: 'link', holdIndex: 7 })
    expect(resolveIncompleteMarkdown('before\n![image](https://example')).toMatchObject({
      kind: 'image',
      holdIndex: 7,
    })

    const mixed = 'before\n```md\n[unfinished link](https://example\nnext line\n![image'
    expect(resolveIncompleteMarkdown(mixed)).toEqual({ holdIndex: 7, kind: 'code', reason: 'code-fence' })
  })
})
