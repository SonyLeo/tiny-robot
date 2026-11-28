import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import type { RenderKatexOptions, RenderKatexResult } from './renderKatex'
import { useKatexRenderer } from './useKatexRenderer'

type DeferredRequest = {
  options: RenderKatexOptions
  resolve: (result: RenderKatexResult) => void
  reject: (error: unknown) => void
}

const createDeferredRenderer = () => {
  const requests: DeferredRequest[] = []
  const renderKatex = (options: RenderKatexOptions) =>
    new Promise<RenderKatexResult>((resolve, reject) => {
      requests.push({ options, resolve, reject })
    })

  return { renderKatex, requests }
}

const readyResult = (html: string): RenderKatexResult => ({
  errorMessage: '',
  html,
  isError: false,
})

const errorResult = (message: string): RenderKatexResult => ({
  errorMessage: message,
  html: '<span class="katex-error">error</span>',
  isError: true,
})

const flushWatcher = async () => {
  await nextTick()
}

describe('useKatexRenderer lifecycle and async ordering', () => {
  it('ignores a resolved render after its scope is disposed', async () => {
    const formula = ref('x')
    const displayMode = ref(false)
    const deferred = createDeferredRenderer()
    const scope = effectScope()
    const renderer = scope.run(() =>
      useKatexRenderer({
        displayMode: () => displayMode.value,
        formula: () => formula.value,
        renderKatex: deferred.renderKatex,
      }),
    )!

    try {
      await flushWatcher()
      expect(deferred.requests).toHaveLength(1)
      expect(renderer.state.value).toBe('loading')

      scope.stop()
      deferred.requests[0].resolve(readyResult('<span>stale</span>'))
      await flushWatcher()

      expect(renderer.state.value).toBe('loading')
      expect(renderer.renderedHtml.value).toBe('')
      expect(renderer.errorMessage.value).toBe('')
      expect(renderer.hasKatexError.value).toBe(false)
    } finally {
      scope.stop()
    }
  })

  it('ignores a rejected render after its scope is disposed without an unhandled rejection', async () => {
    const formula = ref('x')
    const deferred = createDeferredRenderer()
    const scope = effectScope()
    const renderer = scope.run(() =>
      useKatexRenderer({
        displayMode: () => false,
        formula: () => formula.value,
        renderKatex: deferred.renderKatex,
      }),
    )!
    const unhandledRejections: unknown[] = []
    const onUnhandledRejection = (reason: unknown) => unhandledRejections.push(reason)
    process.on('unhandledRejection', onUnhandledRejection)

    try {
      await flushWatcher()
      scope.stop()
      deferred.requests[0].reject(new Error('stale failure'))
      await flushWatcher()

      expect(renderer.state.value).toBe('loading')
      expect(renderer.renderedHtml.value).toBe('')
      expect(renderer.errorMessage.value).toBe('')
      expect(renderer.hasKatexError.value).toBe(false)
      expect(unhandledRejections).toEqual([])
    } finally {
      scope.stop()
      process.off('unhandledRejection', onUnhandledRejection)
    }
  })

  it('recovers after a rejected promise and preserves display mode for the current request', async () => {
    const formula = ref('bad')
    const displayMode = ref(false)
    const deferred = createDeferredRenderer()
    const scope = effectScope()
    const renderer = scope.run(() =>
      useKatexRenderer({
        displayMode: () => displayMode.value,
        formula: () => formula.value,
        renderKatex: deferred.renderKatex,
      }),
    )!

    try {
      await flushWatcher()
      expect(deferred.requests[0].options).toEqual({ displayMode: false, formula: 'bad' })
      deferred.requests[0].reject(new Error('network failure'))
      await flushWatcher()
      expect(renderer.state.value).toBe('error')
      expect(renderer.errorMessage.value).toBe('network failure')
      expect(renderer.hasKatexError.value).toBe(true)
      expect(renderer.renderedHtml.value).toBe('')

      formula.value = 'good'
      displayMode.value = true
      await flushWatcher()
      expect(deferred.requests).toHaveLength(2)
      expect(deferred.requests[1].options).toEqual({ displayMode: true, formula: 'good' })
      deferred.requests[1].resolve(readyResult('<span>good</span>'))
      await flushWatcher()

      expect(renderer.state.value).toBe('ready')
      expect(renderer.renderedHtml.value).toBe('<span>good</span>')
      expect(renderer.errorMessage.value).toBe('')
      expect(renderer.hasKatexError.value).toBe(false)
    } finally {
      scope.stop()
    }
  })

  it('keeps a renderer error result visible before a later successful render', async () => {
    const formula = ref('bad')
    const deferred = createDeferredRenderer()
    const scope = effectScope()
    const renderer = scope.run(() =>
      useKatexRenderer({
        displayMode: () => false,
        formula: () => formula.value,
        renderKatex: deferred.renderKatex,
      }),
    )!

    try {
      await flushWatcher()
      deferred.requests[0].resolve(errorResult('invalid formula'))
      await flushWatcher()
      expect(renderer.state.value).toBe('error')
      expect(renderer.renderedHtml.value).toContain('katex-error')
      expect(renderer.errorMessage.value).toBe('invalid formula')
      expect(renderer.hasKatexError.value).toBe(true)

      formula.value = 'good'
      await flushWatcher()
      deferred.requests[1].resolve(readyResult('<span>good</span>'))
      await flushWatcher()
      expect(renderer.state.value).toBe('ready')
      expect(renderer.renderedHtml.value).toBe('<span>good</span>')
      expect(renderer.errorMessage.value).toBe('')
      expect(renderer.hasKatexError.value).toBe(false)
    } finally {
      scope.stop()
    }
  })

  it('starts a new request for display mode changes alone', async () => {
    const displayMode = ref(false)
    const deferred = createDeferredRenderer()
    const scope = effectScope()
    const renderer = scope.run(() =>
      useKatexRenderer({
        displayMode: () => displayMode.value,
        formula: () => 'x',
        renderKatex: deferred.renderKatex,
      }),
    )!

    try {
      await flushWatcher()
      displayMode.value = true
      await flushWatcher()
      expect(deferred.requests.map(({ options }) => options)).toEqual([
        { displayMode: false, formula: 'x' },
        { displayMode: true, formula: 'x' },
      ])
      deferred.requests[0].resolve(readyResult('<span>old</span>'))
      deferred.requests[1].resolve(readyResult('<span>display</span>'))
      await flushWatcher()
      expect(renderer.state.value).toBe('ready')
      expect(renderer.renderedHtml.value).toBe('<span>display</span>')
    } finally {
      scope.stop()
    }
  })

  it('makes an empty formula idle, invalidates the old request, and stops watching after disposal', async () => {
    const formula = ref('x')
    const deferred = createDeferredRenderer()
    const scope = effectScope()
    const renderer = scope.run(() =>
      useKatexRenderer({
        displayMode: () => false,
        formula: () => formula.value,
        renderKatex: deferred.renderKatex,
      }),
    )!

    try {
      await flushWatcher()
      formula.value = '   '
      await flushWatcher()
      expect(deferred.requests).toHaveLength(1)
      expect(renderer.state.value).toBe('idle')
      expect(renderer.renderedHtml.value).toBe('')
      deferred.requests[0].resolve(readyResult('<span>stale</span>'))
      await flushWatcher()
      expect(renderer.state.value).toBe('idle')
      expect(renderer.renderedHtml.value).toBe('')

      scope.stop()
      formula.value = 'after disposal'
      await flushWatcher()
      expect(deferred.requests).toHaveLength(1)
    } finally {
      scope.stop()
    }
  })

  it('keeps reverse-order results isolated and does not cross-contaminate instances', async () => {
    const firstFormula = ref('first')
    const secondFormula = ref('second')
    const deferred = createDeferredRenderer()
    const firstScope = effectScope()
    const secondScope = effectScope()
    const first = firstScope.run(() =>
      useKatexRenderer({
        displayMode: () => false,
        formula: () => firstFormula.value,
        renderKatex: deferred.renderKatex,
      }),
    )!
    const second = secondScope.run(() =>
      useKatexRenderer({
        displayMode: () => true,
        formula: () => secondFormula.value,
        renderKatex: deferred.renderKatex,
      }),
    )!

    try {
      await flushWatcher()
      firstFormula.value = 'first-updated'
      await flushWatcher()
      expect(deferred.requests.map(({ options }) => options.formula)).toEqual(['first', 'second', 'first-updated'])

      deferred.requests[2].resolve(readyResult('<span>new first</span>'))
      deferred.requests[1].resolve(readyResult('<span>second</span>'))
      deferred.requests[0].resolve(readyResult('<span>old first</span>'))
      await flushWatcher()

      expect(first.renderedHtml.value).toBe('<span>new first</span>')
      expect(second.renderedHtml.value).toBe('<span>second</span>')
      expect(first.state.value).toBe('ready')
      expect(second.state.value).toBe('ready')
    } finally {
      firstScope.stop()
      secondScope.stop()
    }
  })
})
