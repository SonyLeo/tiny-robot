import { effectScope, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TrMarkdownRenderNode, TrMarkdownStreamingPreset } from '../index.type'
import { createTrMarkdownStreamProfiler } from './streamProfiler'
import { useStreamRevealQueue } from './useStreamRevealQueue'

const block = (key: string) => ({
  animationEligible: true,
  animationText: key,
  key,
  node: { type: 'paragraph', children: [{ type: 'text', text: key }] } as TrMarkdownRenderNode,
  skippedBuckets: [],
  skippedCharCount: 0,
  skippedNodeCount: 0,
})

describe('useStreamRevealQueue lifecycle', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not finalize after its effect scope is stopped while settling', async () => {
    vi.useFakeTimers()
    const blocks = ref([block('first')])
    const options = ref({ enabled: true, active: false, preset: 'balanced' as const, resetRevision: 0 })
    const scope = effectScope()
    const queue = scope.run(() => useStreamRevealQueue(blocks, options))!

    try {
      await nextTick()
      queue.onBlockSettled('first')
      expect(queue.phase.value).toBe('settling')

      scope.stop()
      await vi.advanceTimersByTimeAsync(10_000)

      expect(queue.phase.value).toBe('settling')
    } finally {
      scope.stop()
    }
  })

  it('keeps another queue scope alive when the first scope is stopped', async () => {
    vi.useFakeTimers()
    const makeQueue = (key: string) => {
      const blocks = ref([block(key)])
      const options = ref({ enabled: true, active: false, preset: 'balanced' as const, resetRevision: 0 })
      const scope = effectScope()
      const queue = scope.run(() => useStreamRevealQueue(blocks, options))!
      return { options, queue, scope }
    }
    const first = makeQueue('first')
    const second = makeQueue('second')

    try {
      await nextTick()
      first.queue.onBlockSettled('first')
      second.queue.onBlockSettled('second')
      expect(first.queue.phase.value).toBe('settling')
      expect(second.queue.phase.value).toBe('settling')

      first.scope.stop()
      await vi.advanceTimersByTimeAsync(10_000)

      expect(first.queue.phase.value).toBe('settling')
      expect(second.queue.phase.value).toBe('finalized')
    } finally {
      first.scope.stop()
      second.scope.stop()
    }
  })

  it('stops watching source refs after its scope is stopped', async () => {
    vi.useFakeTimers()
    const blocks = ref([block('first')])
    const options = ref({ enabled: true, active: false, preset: 'balanced' as const, resetRevision: 0 })
    const scope = effectScope()
    const queue = scope.run(() => useStreamRevealQueue(blocks, options))!

    try {
      await nextTick()
      queue.onBlockSettled('first')
      expect(queue.phase.value).toBe('settling')

      scope.stop()
      blocks.value = [block('first'), block('second')]
      options.value = { ...options.value, active: true, resetRevision: 1 }
      await nextTick()
      await vi.advanceTimersByTimeAsync(10_000)

      expect(queue.phase.value).toBe('settling')
      expect(queue.items.value).toHaveLength(2)
    } finally {
      scope.stop()
    }
  })

  it('reveals all blocks immediately when animation is disabled', async () => {
    const blocks = ref([block('first'), block('second')])
    const options = ref({ enabled: false, active: true, preset: 'balanced' as const, resetRevision: 0 })
    const scope = effectScope()
    const queue = scope.run(() => useStreamRevealQueue(blocks, options))!

    try {
      await nextTick()
      expect(queue.phase.value).toBe('idle')
      expect(queue.pendingCount.value).toBe(0)
      expect(queue.items.value.map((item) => item.state)).toEqual(['revealed', 'revealed'])
    } finally {
      scope.stop()
    }
  })

  it('exposes queued, animating, and streaming block states through the snapshot', async () => {
    const blocks = ref([block('first'), block('second'), block('third')])
    const options = ref({ enabled: true, active: true, preset: 'balanced' as const, resetRevision: 0 })
    const scope = effectScope()
    const queue = scope.run(() => useStreamRevealQueue(blocks, options))!

    try {
      await nextTick()
      expect(queue.items.value.map((item) => item.state)).toEqual(['animating', 'queued', 'streaming'])
      expect(queue.snapshot.value.streamingIndex).toBe(2)
      queue.onBlockSettled('first')
      expect(queue.items.value.map((item) => item.state)).toEqual(['revealed', 'animating', 'streaming'])
      options.value = { ...options.value, active: false }
      await nextTick()
      expect(queue.items.value[2]?.state).toBe('queued')
      expect(queue.snapshot.value.streamingIndex).toBe(-1)
    } finally {
      scope.stop()
    }
  })

  it('handles empty blocks and ignores settlements for the wrong block', async () => {
    const blocks = ref<typeof block extends (key: string) => infer T ? T[] : never>([])
    const options = ref({ enabled: true, active: false, preset: 'balanced' as const, resetRevision: 0 })
    const scope = effectScope()
    const queue = scope.run(() => useStreamRevealQueue(blocks, options))!

    try {
      await nextTick()
      expect(queue.phase.value).toBe('finalized')
      blocks.value = [block('first'), block('second')]
      await nextTick()
      queue.onBlockSettled('wrong')
      expect(queue.revealedCount.value).toBe(0)
      expect(queue.phase.value).toBe('settling')
      expect(queue.pendingCount.value).toBe(2)
    } finally {
      scope.stop()
    }
  })

  it('does not settle the final block while active and promotes appended blocks', async () => {
    const blocks = ref([block('first'), block('last')])
    const options = ref<{
      enabled: boolean
      active: boolean
      preset: TrMarkdownStreamingPreset
      resetRevision: number
    }>({ enabled: true, active: true, preset: 'balanced', resetRevision: 0 })
    const scope = effectScope()
    const queue = scope.run(() => useStreamRevealQueue(blocks, options))!

    try {
      await nextTick()
      queue.onBlockSettled('last')
      expect(queue.revealedCount.value).toBe(0)
      expect(queue.phase.value).toBe('streaming')

      queue.onBlockSettled('first')
      expect(queue.revealedCount.value).toBe(1)
      blocks.value = [...blocks.value, block('new')]
      await nextTick()
      expect(queue.revealedCount.value).toBe(2)
      expect(queue.items.value[0]?.state).toBe('revealed')
    } finally {
      scope.stop()
    }
  })

  it('ignores settling the final active block and skips duplicate profiler signatures', async () => {
    const blocks = ref([block('only')])
    const options = ref<{
      enabled: boolean
      active: boolean
      preset: TrMarkdownStreamingPreset
      resetRevision: number
    }>({ enabled: true, active: true, preset: 'balanced', resetRevision: 0 })
    const profiler = createTrMarkdownStreamProfiler(ref({ enabled: true, label: 'queue-final', maxEvents: 16 }))
    const scope = effectScope()
    const queue = scope.run(() => useStreamRevealQueue(blocks, options, profiler))!

    try {
      await nextTick()
      expect(queue.snapshot.value.blockCount).toBe(1)
      queue.onBlockSettled('only')
      expect(queue.phase.value).toBe('streaming')
      const transitionCount = profiler.snapshot.value.queueTransitionCount
      blocks.value = [...blocks.value]
      await nextTick()
      expect(profiler.snapshot.value.queueTransitionCount).toBe(transitionCount)
      options.value = { ...options.value, preset: 'silky' }
      await nextTick()
      expect(profiler.snapshot.value.queueTransitionCount).toBe(transitionCount)
    } finally {
      scope.stop()
    }
  })

  it('counts a reset revision as a rewrite and records profiler transitions', async () => {
    const profiler = createTrMarkdownStreamProfiler(ref({ enabled: true, label: 'queue-test', maxEvents: 16 }))
    const recordQueueTransition = vi.spyOn(profiler, 'recordQueueTransition')
    const blocks = ref([block('first')])
    const options = ref({ enabled: true, active: true, preset: 'balanced' as const, resetRevision: 0 })
    const scope = effectScope()
    const queue = scope.run(() => useStreamRevealQueue(blocks, options, profiler))!

    try {
      await nextTick()
      expect(recordQueueTransition).toHaveBeenCalled()
      options.value = { ...options.value, resetRevision: 1 }
      await nextTick()
      expect(queue.rewriteCount.value).toBe(1)
      expect(profiler.snapshot.value.queueTransitionCount).toBe(1)
    } finally {
      scope.stop()
    }
  })
})
