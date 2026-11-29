import { beforeEach, describe, expect, it, vi } from 'vitest'

type Deferred<T> = {
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

const mermaidMock = vi.hoisted(() => {
  let currentConfig: Record<string, unknown> = {}
  const initializeCalls: Record<string, unknown>[] = []
  const parseQueue: Array<Deferred<true> & { code: string; config?: Record<string, unknown> }> = []
  const completedParseConfigs = new Map<string, Record<string, unknown>[]>()
  const startedParseCalls: Array<Deferred<true> & { code: string; config: Record<string, unknown> }> = []
  const renderCalls: Array<{ code: string; config: Record<string, unknown>; id: string }> = []
  const renderRequests: Array<Deferred<{ diagramType: string; svg: string }> & { code: string; id: string }> = []

  const startNextParse = () => {
    const request = parseQueue.shift()
    if (request) {
      request.config = { ...currentConfig }
      startedParseCalls.push({ ...request, config: request.config })
    }
  }

  return {
    initialize: vi.fn((config: Record<string, unknown>) => {
      currentConfig = config
      initializeCalls.push(config)
    }),
    parse: vi.fn(
      (code: string) =>
        new Promise<true>((resolve, reject) => {
          const request: Deferred<true> & { code: string; config?: Record<string, unknown> } = {
            code,
            reject: (reason?: unknown) => {
              reject(reason)
            },
            resolve: (value: true) => {
              if (request.config) {
                const configs = completedParseConfigs.get(code) || []
                configs.push(request.config)
                completedParseConfigs.set(code, configs)
              }
              resolve(value)
            },
          }
          parseQueue.push(request)
        }),
    ),
    render: vi.fn((id: string, code: string) => {
      const configs = completedParseConfigs.get(code) || []
      const config = configs.shift()
      if (!config) {
        throw new Error(`render called without a completed parse: ${code}`)
      }
      renderCalls.push({ code, config, id })
      return new Promise((resolve, reject) => {
        renderRequests.push({
          code,
          id,
          reject,
          resolve: (result) => resolve(result),
        })
      })
    }),
    initializeCalls,
    parseQueue,
    startedParseCalls,
    renderCalls,
    renderRequests,
    startNextParse,
    reset: () => {
      currentConfig = {}
      initializeCalls.length = 0
      parseQueue.length = 0
      completedParseConfigs.clear()
      startedParseCalls.length = 0
      renderCalls.length = 0
      renderRequests.length = 0
    },
  }
})

vi.mock('mermaid', () => ({ default: mermaidMock }))

import { renderMermaid } from './renderMermaid'

describe('renderMermaid', () => {
  beforeEach(() => {
    mermaidMock.reset()
  })

  it('keeps each concurrent render paired with its own Mermaid configuration', async () => {
    const lightRender = renderMermaid({ code: 'light diagram', colorMode: 'light', id: 'light-id' })
    await vi.waitFor(() => expect(mermaidMock.parseQueue).toHaveLength(1))

    const darkRender = renderMermaid({ code: 'dark diagram', colorMode: 'dark', id: 'dark-id' })
    await Promise.resolve()
    expect(mermaidMock.parseQueue).toHaveLength(1)

    mermaidMock.startNextParse()
    expect(mermaidMock.startedParseCalls[0]).toMatchObject({
      code: 'light diagram',
      config: {
        darkMode: false,
        securityLevel: 'strict',
        startOnLoad: false,
        theme: 'default',
      },
    })

    mermaidMock.startedParseCalls[0].resolve(true)
    await vi.waitFor(() => expect(mermaidMock.renderCalls).toHaveLength(1))
    expect(mermaidMock.initializeCalls).toHaveLength(1)
    expect(mermaidMock.parseQueue).toHaveLength(0)
    mermaidMock.renderRequests[0].resolve({
      diagramType: 'flowchart',
      svg: '<svg data-theme="default"></svg>',
    })

    await vi.waitFor(() => expect(mermaidMock.parseQueue).toHaveLength(1))
    mermaidMock.startNextParse()
    mermaidMock.startedParseCalls[1].resolve(true)
    await vi.waitFor(() => expect(mermaidMock.renderRequests).toHaveLength(2))
    mermaidMock.renderRequests[1].resolve({
      diagramType: 'flowchart',
      svg: '<svg data-theme="dark"></svg>',
    })
    const [lightResult, darkResult] = await Promise.all([lightRender, darkRender])

    expect(lightResult.svg).toContain('data-theme="default"')
    expect(darkResult.svg).toContain('data-theme="dark"')
    expect(mermaidMock.initializeCalls).toEqual([
      expect.objectContaining({ darkMode: false, theme: 'default' }),
      expect.objectContaining({ darkMode: true, theme: 'dark' }),
    ])
    expect(mermaidMock.renderCalls).toEqual([
      {
        code: 'light diagram',
        config: {
          darkMode: false,
          securityLevel: 'strict',
          startOnLoad: false,
          theme: 'default',
        },
        id: 'light-id',
      },
      {
        code: 'dark diagram',
        config: {
          darkMode: true,
          securityLevel: 'strict',
          startOnLoad: false,
          theme: 'dark',
        },
        id: 'dark-id',
      },
    ])
    expect(mermaidMock.renderCalls[1]).toMatchObject({
      code: 'dark diagram',
      config: expect.objectContaining({ darkMode: true, theme: 'dark' }),
      id: 'dark-id',
    })
  })

  it('continues with the next render after a parse failure', async () => {
    const failedRender = renderMermaid({ code: 'bad diagram', colorMode: 'light', id: 'bad-id' })
    await vi.waitFor(() => expect(mermaidMock.parseQueue).toHaveLength(1))
    mermaidMock.startNextParse()
    mermaidMock.startedParseCalls[0].reject(new Error('invalid diagram'))
    await expect(failedRender).rejects.toThrow('invalid diagram')

    const successfulRender = renderMermaid({ code: 'good diagram', colorMode: 'dark', id: 'good-id' })
    await vi.waitFor(() => expect(mermaidMock.parseQueue).toHaveLength(1))
    mermaidMock.startNextParse()
    mermaidMock.startedParseCalls[1].resolve(true)
    await vi.waitFor(() => expect(mermaidMock.renderRequests).toHaveLength(1))
    mermaidMock.renderRequests[0].resolve({
      diagramType: 'flowchart',
      svg: '<svg data-theme="dark"></svg>',
    })

    await expect(successfulRender).resolves.toMatchObject({
      diagramType: 'flowchart',
      svg: expect.stringContaining('data-theme="dark"'),
    })
    expect(mermaidMock.renderCalls).toHaveLength(1)
  })

  it('keeps the mutex through render rejection and preserves the original source and id', async () => {
    const firstRender = renderMermaid({ code: '  first diagram  ', colorMode: 'light', id: 'first-id' })
    await vi.waitFor(() => expect(mermaidMock.parseQueue).toHaveLength(1))
    mermaidMock.startNextParse()
    mermaidMock.startedParseCalls[0].resolve(true)
    await vi.waitFor(() => expect(mermaidMock.renderCalls).toHaveLength(1))

    const secondRender = renderMermaid({ code: '  second diagram  ', colorMode: 'dark', id: 'second-id' })
    await Promise.resolve()
    expect(mermaidMock.initializeCalls).toHaveLength(1)
    expect(mermaidMock.parseQueue).toHaveLength(0)

    const renderError = new Error('render failed')
    mermaidMock.renderRequests[0].reject(renderError)
    await expect(firstRender).rejects.toBe(renderError)

    await vi.waitFor(() => expect(mermaidMock.initializeCalls).toHaveLength(2))
    await vi.waitFor(() => expect(mermaidMock.parseQueue).toHaveLength(1))
    mermaidMock.startNextParse()
    mermaidMock.startedParseCalls[1].resolve(true)
    await vi.waitFor(() => expect(mermaidMock.renderCalls).toHaveLength(2))
    mermaidMock.renderRequests[1].resolve({
      diagramType: 'flowchart',
      svg: '<svg data-theme="dark"></svg>',
    })

    await expect(secondRender).resolves.toMatchObject({ diagramType: 'flowchart' })
    expect(mermaidMock.renderCalls).toEqual([
      expect.objectContaining({ code: '  first diagram  ', id: 'first-id' }),
      expect.objectContaining({ code: '  second diagram  ', id: 'second-id' }),
    ])
  })
})
