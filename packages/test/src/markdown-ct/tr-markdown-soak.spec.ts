import { writeFile } from 'node:fs/promises'
import { expect, test } from '@playwright/experimental-ct-vue'
import type { Locator, Page, TestInfo } from '@playwright/test'
import TrMarkdownSoakStory from './TrMarkdownSoak.story.vue'
import type { MarkdownSoakInstance } from './TrMarkdownSoak.story.vue'

const SOAK_FLAG = 'TINY_ROBOT_MARKDOWN_SOAK'
const SOAK_DURATION_MS = 10 * 60 * 1000
const MIN_INTERACTIONS = 100
const REMOUNT_INTERVAL = 25
const MAX_DOCUMENT_LENGTH = 12_000
const PROFILER_TIMELINE_MAX = 48
const INSTANCE_IDS = ['alpha', 'bravo', 'charlie', 'delta'] as const

type InstanceId = (typeof INSTANCE_IDS)[number]
type SoakOperation = 'append' | 'rewrite'

type ProfilerSnapshot = {
  eventCount: number
  finalizeCount: number
  lastEventType: string
  timeline: string[]
  trackedBlockCount: number
}

type RootObservation = {
  blockCount: number
  domNodeCount: number
  eventCount: number
  interaction: number
  instanceId: string
  sourceLength: number
  pendingCount: number
  profilerTimelineLength: number
  rewriteCount: number
  state: string
  textLength: number
  trackedBlockCount: number
}

type HeapObservation = {
  gcAvailable: boolean
  supported: boolean
  usedJsHeapSize: number | null
}

type SoakReport = {
  environment: {
    browser: string
    devicePixelRatio: number
    platform: string
    seed: number
    timeOrigin: number
  }
  interactions: number
  streamUpdates: number
  appendOperations: number
  rolloverOperations: number
  rewriteOperations: number
  finalizeOperations: number
  remounts: number
  durationMs: number
  browserDurationMs: number | null
  pageErrors: string[]
  maxDomNodeCount: number
  maxSourceLength: number
  maxDomTextLength: number
  maxProfilerTimelineLength: number
  maxEventCount: number
  maxTrackedBlockCount: number
  maxBlockCount: number
  trackedBlockSamples: Array<{ interaction: number; blockCount: number; trackedBlockCount: number }>
  heap: {
    supported: boolean
    gcAvailable: boolean
    samples: HeapObservation[]
    firstUsedJsHeapSize: number | null
    lastUsedJsHeapSize: number | null
  }
  instrumentation: string
}

const fixedSeed = 0x5eed

const createRandom = (seed: number) => {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x1_0000_0000
  }
}

const contentFor = (id: InstanceId, revision: number, seed: number) => {
  const marker = `soak-${id}-${revision}-${seed.toString(16)}`
  const paragraphs = [
    `The ${id} stream keeps a deterministic marker ${marker} while its document changes.`,
    `中文内容 ${marker} checks grapheme and parser paths without making the fixture unbounded.`,
  ]
  const list = `1. ${id} stable item ${revision}\n2. ${id} repeatable item ${seed % 97}`
  const link = `[${id} semantic link](https://example.test/soak/${id}/${revision})`
  const code = `\n\n\`\`\`ts\nconst soakInstance = '${id}'\nconst soakRevision = ${revision}\nconsole.log(soakInstance, soakRevision)\n\`\`\`\n`
  const table = `\n| instance | revision | marker |\n| :--- | ---: | :---: |\n| ${id} | ${revision} | ${marker} |\n`
  return `# Markdown soak ${id}\n\n## Revision ${revision}\n\n${paragraphs.join('\n\n')}\n\n${list}\n\n${link}\n${code}${table}\n<!-- ${marker} -->\n`
}

const appendFor = (id: InstanceId, revision: number, seed: number) =>
  `\n\n### Append ${revision}\n\n${id} appended marker soak-${id}-append-${revision}-${seed.toString(16)}.\n`

const createInstances = (revision = 0): MarkdownSoakInstance[] =>
  INSTANCE_IDS.map((id, index) => ({
    active: false,
    content: contentFor(id, revision, fixedSeed + index),
    id,
  }))

const rootFor = (component: Locator, kind: 'static' | 'stream', id: string) =>
  component.locator(`[data-render-kind="${kind}"][data-instance-id="${id}"] .tr-markdown-root`)

const readProfiler = async (root: Locator): Promise<ProfilerSnapshot | null> => {
  const raw = await root.getAttribute('data-stream-profiler-debug')
  if (!raw) return null

  return JSON.parse(raw) as ProfilerSnapshot
}

const readObservation = async (root: Locator, interaction: number, sourceLength: number): Promise<RootObservation> => {
  const profiler = await readProfiler(root)
  return {
    blockCount: Number(await root.getAttribute('data-stream-block-count')) || 0,
    domNodeCount: await root.locator('*').count(),
    eventCount: profiler?.eventCount || 0,
    interaction,
    instanceId: (await root.locator('xpath=..').getAttribute('data-instance-id')) || 'unknown',
    pendingCount: Number(await root.getAttribute('data-stream-pending-count')) || 0,
    profilerTimelineLength: profiler?.timeline.length || 0,
    rewriteCount: Number(await root.getAttribute('data-stream-rewrite-count')) || 0,
    state: (await root.getAttribute('data-stream-state')) || 'unknown',
    sourceLength,
    textLength: (await root.textContent())?.length || 0,
    trackedBlockCount: profiler?.trackedBlockCount || 0,
  }
}

const readHeap = async (page: Page): Promise<HeapObservation> =>
  page.evaluate(() => {
    const performanceWithMemory = performance as Performance & {
      memory?: { usedJSHeapSize?: number }
    }
    const memory = performanceWithMemory.memory
    return {
      gcAvailable: typeof (window as Window & { gc?: () => void }).gc === 'function',
      supported: Boolean(memory && typeof memory.usedJSHeapSize === 'number'),
      usedJsHeapSize: typeof memory?.usedJSHeapSize === 'number' ? memory.usedJSHeapSize : null,
    }
  })

const canonicalDom = async (root: Locator) =>
  root.evaluate((element) => {
    const normalize = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return (node.textContent || '').replace(/\s+/g, ' ')
      if (node.nodeType !== Node.ELEMENT_NODE) return ''

      const current = node as HTMLElement
      if (current.matches('.tr-markdown__stream-text, .tr-markdown__stream-char')) {
        return Array.from(current.childNodes, normalize).join('')
      }

      const tag = current.tagName.toLowerCase()
      const textAlign = current.style.getPropertyValue('text-align').trim()
      const attributes = Array.from(current.attributes)
        .filter(({ name }) => name !== 'class' && name !== 'style' && !name.startsWith('data-'))
        .sort((left, right) => left.name.localeCompare(right.name))
        .map(({ name, value }) => ` ${name}="${value}"`)
        .join('')
      const semanticStyle = textAlign ? ` style="text-align:${textAlign}"` : ''
      return `<${tag}${attributes}${semanticStyle}>${Array.from(current.childNodes, normalize).join('')}</${tag}>`
    }

    return Array.from(element.childNodes, normalize).join('').replace(/\s+/g, ' ').trim()
  })

const waitForFinalized = async (root: Locator) => {
  await expect.poll(async () => await root.getAttribute('data-stream-state'), { timeout: 30_000 }).toBe('finalized')
  await expect.poll(async () => await root.getAttribute('data-stream-pending-count'), { timeout: 30_000 }).toBe('0')
}

const yieldToBrowserFrame = async (page: Page) => {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve())
      }),
  )
}

const updateProps = async (
  component: {
    update: (options: {
      props: { instances: MarkdownSoakInstance[]; staticInstances: MarkdownSoakInstance[] }
    }) => Promise<void>
  },
  instances: MarkdownSoakInstance[],
) => {
  await component.update({
    props: {
      instances,
      staticInstances: instances.map((instance) => ({ ...instance, active: false })),
    },
  })
}

test.describe('TrMarkdown P05 long-running soak', () => {
  test('keeps four deterministic streams bounded through ten minutes of updates', async ({
    mount,
    page,
  }, testInfo: TestInfo) => {
    test.skip(process.env[SOAK_FLAG] !== '1', `set ${SOAK_FLAG}=1 to run the ten-minute browser soak`)
    test.setTimeout(12 * 60 * 1000)

    const pageErrors: string[] = []
    const onPageError = (error: Error) => pageErrors.push(error.message)
    page.on('pageerror', onPageError)

    const random = createRandom(fixedSeed)
    const observations: RootObservation[] = []
    const heapSamples: HeapObservation[] = []
    let instances = createInstances()
    const component = await mount(TrMarkdownSoakStory, {
      props: { instances, staticInstances: instances },
    })
    let interactions = 0
    let streamUpdates = 0
    let appendOperations = 0
    let rolloverOperations = 0
    let rewriteOperations = 0
    let finalizeOperations = 0
    let remounts = 0
    const nodeStartedAt = performance.now()
    const nodeDeadline = nodeStartedAt + SOAK_DURATION_MS
    const browserStartedAt = await page.evaluate(() => performance.now())
    let report: SoakReport | undefined

    const collect = async () => {
      for (const id of INSTANCE_IDS) {
        const source = instances.find((instance) => instance.id === id)?.content || ''
        observations.push(await readObservation(rootFor(component, 'stream', id), interactions, source.length))
      }
      if (interactions % 10 === 0) heapSamples.push(await readHeap(page))
    }

    try {
      for (const id of INSTANCE_IDS) await waitForFinalized(rootFor(component, 'stream', id))
      await collect()

      while (performance.now() < nodeDeadline || interactions < MIN_INTERACTIONS) {
        const index = Math.floor(random() * INSTANCE_IDS.length)
        const id = INSTANCE_IDS[index]
        const operation: SoakOperation = interactions % 5 === 0 || random() >= 0.55 ? 'rewrite' : 'append'
        const current = instances[index]
        const revision = interactions + 1
        const chunkCount = 2 + Math.floor(random() * 4)
        let nextContent = operation === 'rewrite' ? contentFor(id, revision, fixedSeed + index) : current.content
        if (operation === 'rewrite') rewriteOperations += 1

        for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex += 1) {
          const addition = appendFor(id, revision * 10 + chunkIndex, fixedSeed + index)
          const candidate = `${nextContent}${addition}`
          if (candidate.length <= MAX_DOCUMENT_LENGTH) {
            nextContent = candidate
          } else {
            nextContent = `${contentFor(id, revision * 10 + chunkIndex, fixedSeed + index)}${addition}`
            rolloverOperations += 1
          }
          expect(nextContent).not.toBe(instances[index].content)
          const nextInstances = instances.map((instance, currentIndex) =>
            currentIndex === index ? { ...instance, active: true, content: nextContent } : instance,
          )
          await updateProps(component, nextInstances)
          const streamRoot = rootFor(component, 'stream', id)
          await expect
            .poll(async () => await streamRoot.getAttribute('data-stream-state'), { timeout: 30_000 })
            .toBe('streaming')
          await expect(streamRoot).toContainText(`soak-${id}`)
          await yieldToBrowserFrame(page)
          instances = nextInstances
          streamUpdates += 1
          if (operation === 'append') appendOperations += 1
        }

        interactions += 1
        const streamRoot = rootFor(component, 'stream', id)

        const finalizedInstances = instances.map((instance, currentIndex) =>
          currentIndex === index ? { ...instance, active: false } : instance,
        )
        await updateProps(component, finalizedInstances)
        await waitForFinalized(streamRoot)
        instances = finalizedInstances
        finalizeOperations += 1
        await collect()

        if (interactions % REMOUNT_INTERVAL === 0) {
          const remountedInstances = instances.map((instance, instanceIndex) =>
            instanceIndex === 0 ? instance : { ...instance, generation: (instance.generation || 0) + 1 },
          )
          instances = remountedInstances
          await updateProps(component, instances)
          remounts += 1
          for (const instanceId of INSTANCE_IDS) await waitForFinalized(rootFor(component, 'stream', instanceId))
          await collect()
        }
      }

      for (const id of INSTANCE_IDS) await waitForFinalized(rootFor(component, 'stream', id))
      for (const id of INSTANCE_IDS) {
        const streamRoot = rootFor(component, 'stream', id)
        const staticRoot = rootFor(component, 'static', id)
        await expect(streamRoot.locator('.tr-markdown__code-highlight')).toHaveCount(1)
        await expect(staticRoot.locator('.tr-markdown__code-highlight')).toHaveCount(1)
        await expect(streamRoot).toHaveText((await staticRoot.textContent()) || '')
        expect(await canonicalDom(streamRoot)).toBe(await canonicalDom(staticRoot))
      }
    } finally {
      await component.unmount()
      const browserEndedAt = await page.evaluate(() => performance.now())
      const environment = await page.evaluate(() => ({
        browser: navigator.userAgent,
        devicePixelRatio: window.devicePixelRatio,
        platform: navigator.platform,
        seed: 0x5eed,
        timeOrigin: performance.timeOrigin,
      }))
      const heapSupported = heapSamples.some((sample) => sample.supported)
      const maxOrZero = (values: number[]) => (values.length ? Math.max(...values) : 0)
      report = {
        environment,
        interactions,
        streamUpdates,
        appendOperations,
        rolloverOperations,
        rewriteOperations,
        finalizeOperations,
        remounts,
        durationMs: performance.now() - nodeStartedAt,
        browserDurationMs: browserEndedAt - browserStartedAt,
        pageErrors,
        maxDomNodeCount: maxOrZero(observations.map((observation) => observation.domNodeCount)),
        maxSourceLength: maxOrZero(observations.map((observation) => observation.sourceLength)),
        maxDomTextLength: maxOrZero(observations.map((observation) => observation.textLength)),
        maxProfilerTimelineLength: maxOrZero(observations.map((observation) => observation.profilerTimelineLength)),
        maxEventCount: maxOrZero(observations.map((observation) => observation.eventCount)),
        maxTrackedBlockCount: maxOrZero(observations.map((observation) => observation.trackedBlockCount)),
        maxBlockCount: maxOrZero(observations.map((observation) => observation.blockCount)),
        trackedBlockSamples: observations
          .filter((observation) => observation.trackedBlockCount > 0)
          .filter((_, index) => index % 10 === 0)
          .map((observation) => ({
            interaction: observation.interaction,
            blockCount: observation.blockCount,
            trackedBlockCount: observation.trackedBlockCount,
          })),
        heap: {
          supported: heapSupported,
          gcAvailable: heapSamples.some((sample) => sample.gcAvailable),
          samples: heapSamples,
          firstUsedJsHeapSize: heapSamples.find((sample) => sample.usedJsHeapSize !== null)?.usedJsHeapSize || null,
          lastUsedJsHeapSize:
            [...heapSamples].reverse().find((sample) => sample.usedJsHeapSize !== null)?.usedJsHeapSize || null,
        },
        instrumentation:
          'Profiler maxEvents is 64, while the implementation retains at most 48 timeline labels; both cumulative eventCount and timeline length are reported. DOM count is a render-shape observation, not a memory-leak budget. Alpha keeps one component instance for the full run; other stream keys rotate every 25 interactions. Timer, RAF, and listener counts are intentionally not monkey-patched because framework activity would make those counts non-attributable. Heap values are reported only when the browser exposes them; no GC or heap budget is asserted.',
      }
      const reportPath = testInfo.outputPath('p05-markdown-soak-report.json')
      await writeFile(reportPath, JSON.stringify(report, null, 2), 'utf8')
      await testInfo.attach('p05-markdown-soak-report.json', {
        path: reportPath,
        contentType: 'application/json',
      })
      page.off('pageerror', onPageError)
    }

    expect(interactions).toBeGreaterThanOrEqual(MIN_INTERACTIONS)
    expect(streamUpdates).toBeGreaterThanOrEqual(interactions * 2)
    expect(rewriteOperations).toBeGreaterThan(0)
    expect(finalizeOperations).toBe(interactions)
    expect(remounts).toBeGreaterThan(0)
    expect(pageErrors).toEqual([])
    expect(report).toBeDefined()
    if (!report) return
    expect(report.durationMs).toBeGreaterThanOrEqual(SOAK_DURATION_MS)
    expect(report.maxSourceLength).toBeLessThanOrEqual(MAX_DOCUMENT_LENGTH)
    expect(report.maxProfilerTimelineLength).toBeLessThanOrEqual(PROFILER_TIMELINE_MAX)
  })
})
