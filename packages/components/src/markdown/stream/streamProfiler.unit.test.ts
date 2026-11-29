import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTrMarkdownStreamProfiler, resolveTrMarkdownStreamProfilerOptions } from './streamProfiler'

const blockCommit = (blockKey: string) => ({
  blockChars: blockKey.length,
  blockIndex: 0,
  blockKey,
  durationMs: 1,
  phase: 'update' as const,
  state: 'revealed' as const,
})

describe('createTrMarkdownStreamProfiler resource bounds', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('normalizes maxEvents with exact default, fraction, minimum, and maximum values', () => {
    expect(resolveTrMarkdownStreamProfilerOptions(true)).toEqual({
      enabled: true,
      label: 'tr-markdown-stream',
      maxEvents: 48,
    })
    expect(resolveTrMarkdownStreamProfilerOptions(false)).toEqual({
      enabled: false,
      label: 'tr-markdown-stream',
      maxEvents: 48,
    })
    expect(resolveTrMarkdownStreamProfilerOptions(undefined)).toEqual({
      enabled: false,
      label: 'tr-markdown-stream',
      maxEvents: 48,
    })
    expect(resolveTrMarkdownStreamProfilerOptions({ enabled: true }).maxEvents).toBe(48)
    expect(resolveTrMarkdownStreamProfilerOptions({ enabled: true, maxEvents: 12.9 }).maxEvents).toBe(12)
    expect(resolveTrMarkdownStreamProfilerOptions({ enabled: true, maxEvents: -10 }).maxEvents).toBe(8)
    expect(
      resolveTrMarkdownStreamProfilerOptions({ enabled: true, maxEvents: Number.MAX_SAFE_INTEGER }).maxEvents,
    ).toBe(256)
    expect(resolveTrMarkdownStreamProfilerOptions({ enabled: true, maxEvents: Number.NaN }).maxEvents).toBe(48)
    expect(
      resolveTrMarkdownStreamProfilerOptions({ enabled: true, maxEvents: Number.POSITIVE_INFINITY }).maxEvents,
    ).toBe(48)
  })

  it('applies normalized maxEvents values through the creator observable timeline', () => {
    const recordInputs = (maxEvents: number, count: number) => {
      const profiler = createTrMarkdownStreamProfiler({ enabled: true, maxEvents })

      for (let index = 0; index < count; index += 1) {
        profiler.recordInput({ appendedChars: index + 1, contentLength: index + 1, updateKind: 'append' })
      }

      return profiler
    }

    expect(recordInputs(0, 9).snapshot.value.timeline).toHaveLength(8)
    expect(recordInputs(-10, 9).snapshot.value.timeline).toHaveLength(8)
    expect(recordInputs(12.9, 13).snapshot.value.timeline).toHaveLength(12)
  })

  it('shrinks a reactive event window without losing cumulative events', () => {
    const options = ref({ enabled: true, label: 'window', maxEvents: 32 })
    const profiler = createTrMarkdownStreamProfiler(options)

    for (let index = 0; index < 20; index += 1) {
      profiler.recordInput({ appendedChars: index + 1, contentLength: index + 1, updateKind: 'append' })
    }

    expect(profiler.snapshot.value.eventCount).toBe(20)
    expect(profiler.snapshot.value.timeline).toHaveLength(20)

    options.value = { ...options.value, maxEvents: 8 }
    profiler.recordInput({ appendedChars: 21, contentLength: 21, updateKind: 'append' })

    expect(profiler.snapshot.value.eventCount).toBe(21)
    expect(profiler.snapshot.value.inputCount).toBe(21)
    expect(profiler.snapshot.value.timeline).toHaveLength(8)
    expect(profiler.snapshot.value.timeline.at(-1)).toBe('input:append/+21')
    expect(profiler.snapshot.value.timeline[0]).toBe('input:append/+14')
  })

  it('reacts to enabled and config changes, resets state, and isolates instances', () => {
    const options = ref({ enabled: true, label: 'first', maxEvents: 8 })
    const profiler = createTrMarkdownStreamProfiler(options)
    const other = createTrMarkdownStreamProfiler({ enabled: true, label: 'other', maxEvents: 8 })

    profiler.recordInput({ appendedChars: 3, contentLength: 3, updateKind: 'append' })
    other.recordInput({ appendedChars: 1, contentLength: 1, updateKind: 'append' })
    expect(profiler.snapshot.value).toMatchObject({ enabled: true, label: 'first', eventCount: 1, inputCount: 1 })
    expect(other.snapshot.value).toMatchObject({ enabled: true, label: 'other', eventCount: 1, inputCount: 1 })

    options.value = { enabled: false, label: 'disabled', maxEvents: Number.POSITIVE_INFINITY }
    profiler.recordInput({ appendedChars: 2, contentLength: 5, updateKind: 'append' })
    expect(profiler.snapshot.value).toMatchObject({ enabled: true, label: 'first', eventCount: 1, inputCount: 1 })

    options.value = { enabled: true, label: 're-enabled', maxEvents: 12.9 }
    profiler.recordInput({ appendedChars: 4, contentLength: 9, updateKind: 'append' })
    expect(profiler.snapshot.value).toMatchObject({
      enabled: true,
      label: 're-enabled',
      eventCount: 2,
      inputAppendChars: 7,
    })

    const sessionId = profiler.snapshot.value.sessionId
    profiler.recordBlockCommit(blockCommit('reset-me'))
    profiler.reset()
    expect(profiler.snapshot.value).toMatchObject({
      enabled: true,
      label: 're-enabled',
      sessionId: sessionId + 1,
      eventCount: 0,
      blockCommitCount: 0,
      trackedBlockCount: 0,
      timeline: [],
    })
    expect(other.snapshot.value.eventCount).toBe(1)
  })

  it('keeps repeated keys distinct once and bounds the recent key window', () => {
    const profiler = createTrMarkdownStreamProfiler({ enabled: true, maxEvents: 48 })

    profiler.recordBlockCommit(blockCommit('same'))
    profiler.recordBlockCommit(blockCommit('same'))
    expect(profiler.snapshot.value.trackedBlockCount).toBe(1)

    for (let index = 0; index < 256; index += 1) {
      profiler.recordBlockCommit(blockCommit(`block-${index}`))
    }
    expect(profiler.snapshot.value.trackedBlockCount).toBe(256)

    // Re-recording a key refreshes its position in the recent window without
    // changing the public distinct count or the cumulative commit count.
    profiler.recordBlockCommit(blockCommit('block-0'))
    profiler.recordBlockCommit(blockCommit('block-new'))
    expect(profiler.snapshot.value.trackedBlockCount).toBe(256)
    expect(profiler.snapshot.value.blockCommitCount).toBe(260)
  })

  it('aggregates calculation, frame, commit, token, and timeline samples', () => {
    const profiler = createTrMarkdownStreamProfiler({ enabled: true, maxEvents: 32 })

    profiler.recordCalculation({ durationMs: 10, itemCount: 2, name: 'parse', textLength: 20 })
    profiler.recordCalculation({ durationMs: 30, itemCount: 4, name: 'parse', textLength: 40 })
    profiler.recordCalculation({ durationMs: 20, itemCount: 1, name: 'block-diff', textLength: 20 })
    profiler.recordCalculation({ durationMs: 40, itemCount: 3, name: 'block-diff', textLength: 40 })
    profiler.recordAnimationFrame({
      backlog: 2,
      durationMs: 2,
      frameIntervalMs: 1000 / 60,
      inputActive: true,
      revealChars: 3,
    })
    profiler.recordAnimationFrame({
      backlog: 5,
      durationMs: Number.POSITIVE_INFINITY,
      frameIntervalMs: 0,
      inputActive: false,
      revealChars: 0,
      skipped: true,
    })
    profiler.recordRootCommit({ blockCount: 2, durationMs: 4, phase: 'mount', textLength: 20 })
    profiler.recordRootCommit({ blockCount: 3, durationMs: 8, phase: 'update', textLength: 30 })
    profiler.recordBlockCommit({ ...blockCommit('aggregate'), durationMs: 6, phase: 'mount' })
    profiler.recordTokenSchedule({
      action: 'patch',
      blockKey: 'aggregate',
      deletedCount: 1,
      durationMs: 3,
      insertedCount: 2,
      preservedCount: 4,
      replacedCount: 1,
      segmentCount: 5,
    })

    expect(profiler.snapshot.value).toMatchObject({
      eventCount: 10,
      parseCount: 2,
      parseAvgMs: 20,
      blockDiffCount: 2,
      blockDiffAvgMs: 30,
      animationFrameCount: 2,
      frameAvgMs: 1,
      frameLastMs: 0,
      frameMaxMs: 2,
      slowFrameCount: 1,
      revealFrameCount: 1,
      skippedFrameCount: 1,
      fpsSampleCount: 1,
      rootCommitCount: 2,
      rootCommitAvgMs: 6,
      rootCommitLastPhase: 'update',
      rootCommitMountCount: 1,
      rootCommitUpdateCount: 1,
      blockCommitCount: 1,
      blockCommitAvgMs: 6,
      blockCommitMountCount: 1,
      blockCommitUpdateCount: 0,
      tokenScheduleCount: 1,
      tokenPreservedCount: 4,
      tokenInsertedCount: 2,
      tokenDeletedCount: 1,
      tokenReplacedCount: 1,
      lastEventType: 'token-schedule',
    })
    expect(profiler.snapshot.value.frameIntervalAvgMs).toBeCloseTo(1000 / 60, 10)
    expect(profiler.snapshot.value.fpsCurrent).toBeCloseTo(60, 10)
    expect(profiler.snapshot.value.timeline).toEqual([
      'parse:10.00ms/2',
      'parse:30.00ms/4',
      'diff:20.00ms/1',
      'diff:40.00ms/3',
      'frame:3/2/2.00ms/60fps',
      'frame:0/5/Infinityms/0fps',
      'root:mount/4.00ms/b2',
      'root:update/8.00ms/b3',
      'block:revealed/6.00ms/#0',
      'token:patch/+2/=4/-1/~1',
    ])
  })

  it('records rewrite, queue settle/finalize, invalid durations, and invalid frame intervals', () => {
    const profiler = createTrMarkdownStreamProfiler({ enabled: true, maxEvents: 32 })

    profiler.recordInput({ appendedChars: 0, contentLength: 12, updateKind: 'rewrite' })
    profiler.recordQueueTransition({
      activeIndex: 0,
      animatingIndex: 0,
      blockCount: 2,
      fromPhase: 'streaming',
      phase: 'settling',
      queueLength: 1,
      streamingIndex: 1,
    })
    profiler.recordQueueTransition({
      activeIndex: -1,
      animatingIndex: -1,
      blockCount: 2,
      fromPhase: 'settling',
      phase: 'finalized',
      queueLength: 0,
      streamingIndex: -1,
    })
    profiler.recordAnimationFrame({
      backlog: 1,
      durationMs: Number.NaN,
      frameIntervalMs: -1,
      inputActive: false,
      revealChars: 0,
    })
    profiler.recordAnimationFrame({
      backlog: 2,
      durationMs: 0,
      frameIntervalMs: Number.NaN,
      inputActive: false,
      revealChars: 0,
    })
    profiler.recordAnimationFrame({
      backlog: 3,
      durationMs: 1,
      frameIntervalMs: 1,
      inputActive: false,
      revealChars: 1,
    })
    profiler.recordAnimationFrame({
      backlog: 0,
      durationMs: 0,
      frameIntervalMs: Number.MIN_VALUE,
      inputActive: false,
      revealChars: 0,
    })
    profiler.recordCalculation({ durationMs: 0, name: 'parse' })
    profiler.recordRootCommit({ blockCount: 0, durationMs: Number.NaN, phase: 'update', textLength: 0 })
    profiler.recordBlockCommit({
      ...blockCommit('invalid-duration'),
      blockIndex: 1,
      durationMs: Number.POSITIVE_INFINITY,
      phase: 'update',
    })
    profiler.recordTokenSchedule({
      action: 'idle',
      deletedCount: 0,
      durationMs: 0,
      insertedCount: 0,
      preservedCount: 0,
      replacedCount: 0,
      segmentCount: 0,
    })

    expect(profiler.snapshot.value).toMatchObject({
      inputRewriteCount: 1,
      queueTransitionCount: 2,
      settleCount: 1,
      finalizeCount: 1,
      animationFrameCount: 4,
      frameAvgMs: 0.25,
      frameLastMs: 0,
      frameMaxMs: 1,
      fpsSampleCount: 2,
      fpsCurrent: 0,
      fpsMax: 120,
      rootCommitCount: 1,
      rootCommitLastMs: 0,
      rootCommitMaxMs: 0,
      blockCommitCount: 1,
      blockCommitLastMs: 0,
      blockCommitMaxMs: 0,
      tokenScheduleCount: 1,
      parseCount: 1,
    })
    expect(profiler.snapshot.value.fpsCurrent).toBe(0)
    expect(profiler.snapshot.value.timeline).toEqual([
      'input:rewrite/+0',
      'queue:streaming->settling/q1',
      'queue:settling->finalized/q0',
      'frame:0/1/0.00ms/0fps',
      'frame:0/2/0.00ms/0fps',
      'frame:1/3/1.00ms/120fps',
      'frame:0/0/0.00ms/0fps',
      'parse:0.00ms/0',
      'root:update/0.00ms/b0',
      'block:revealed/Infinityms/#1',
      'token:idle/+0/=0/-0/~0',
    ])
  })

  it('keeps every public recorder disabled without changing the snapshot', () => {
    const profiler = createTrMarkdownStreamProfiler({ enabled: false, label: '', maxEvents: 0 })
    const initial = { ...profiler.snapshot.value, timeline: [...profiler.snapshot.value.timeline] }

    profiler.recordAnimationFrame({
      backlog: 1,
      durationMs: 1,
      frameIntervalMs: 16,
      inputActive: false,
      revealChars: 1,
    })
    profiler.recordBlockCommit(blockCommit('disabled'))
    profiler.recordCalculation({ durationMs: 1, name: 'parse' })
    profiler.recordInput({ appendedChars: 1, contentLength: 1, updateKind: 'append' })
    profiler.recordQueueTransition({
      activeIndex: 0,
      animatingIndex: 0,
      blockCount: 1,
      fromPhase: 'idle',
      phase: 'streaming',
      queueLength: 0,
      streamingIndex: 0,
    })
    profiler.recordRootCommit({ blockCount: 1, durationMs: 1, phase: 'mount', textLength: 1 })
    profiler.recordTokenSchedule({
      action: 'idle',
      deletedCount: 0,
      durationMs: 0,
      insertedCount: 0,
      preservedCount: 0,
      replacedCount: 0,
      segmentCount: 0,
    })

    expect(profiler.snapshot.value).toEqual(initial)
  })

  it('uses Date.now when performance is unavailable and falls back to default labels', () => {
    vi.stubGlobal('performance', undefined)
    const profiler = createTrMarkdownStreamProfiler({ enabled: true, label: '', maxEvents: 8 })

    profiler.recordInput({ appendedChars: 0, contentLength: 0, updateKind: 'append' })

    expect(profiler.snapshot.value.label).toBe('tr-markdown-stream')
    expect(profiler.snapshot.value.lastEventName).toBe('input:append/+0')
    expect(Number.isFinite(profiler.snapshot.value.createdAt)).toBe(true)
  })
})
