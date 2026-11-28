import { expect, test } from '@playwright/experimental-ct-vue'
import type { Locator, Page, TestInfo } from '@playwright/test'
import TrMarkdownStory from './TrMarkdown.story.vue'

type StreamSnapshot = {
  blockCount: number
  parseCount: number
  parseAvgMs: number
  rootCommitCount: number
  rootCommitAvgMs: number
  rootCommitMaxMs: number
  inputCount: number
  inputAppendChars: number
  inputRewriteCount: number
  finalizeCount: number
  blockCommitCount: number
  blockCommitMaxMs: number
  rootCommitUpdateCount: number
  updateKind: string
}

type LongTaskSummary = {
  supported: boolean
  intervalStartMs: number | null
  intervalEndMs: number | null
  entries: Array<{ startTime: number; duration: number }> | null
  count: number | null
  totalMs: number | null
}

type BrowserMeasurement = {
  sampleIndex: number
  warmup: boolean
  scenario: string
  requestedChars: number
  actualChars: number
  domNodeCount: number
  completionMs: number
  finalMarkerMs: number
  elapsedToFinalizedMs: number | null
  finalizationWaitMs: number | null
  completionPhase: 'mount' | 'update'
  longTaskToMarker: LongTaskSummary
  longTaskThroughFinalization: LongTaskSummary
  stream?: StreamSnapshot
}

type MeasurementSummary = {
  scenario: string
  requestedChars: number
  samples: number
  completionMs: { p50: number; p95: number }
  finalMarkerMs: { p50: number; p95: number }
  elapsedToFinalizedMs: { p50: number | null; p95: number | null }
  finalizationWaitMs: { p50: number | null; p95: number | null }
  longTaskToMarkerSupported: boolean
  longTaskToMarkerCount: { p50: number | null; p95: number | null }
  longTaskToMarkerTotalMs: { p50: number | null; p95: number | null }
  longTaskThroughFinalizationSupported: boolean
  longTaskThroughFinalizationCount: { p50: number | null; p95: number | null }
  longTaskThroughFinalizationTotalMs: { p50: number | null; p95: number | null }
  actualChars: { min: number; max: number }
  domNodeCount: { min: number; max: number }
  stream: StreamSnapshot | undefined
}

const BENCHMARK_FLAG = 'TINY_ROBOT_MARKDOWN_BROWSER_BENCH'
const WARMUP_SAMPLES = 2
const MEASURED_SAMPLES = 20
const markerFor = (scenario: string) => `R5-${scenario}-complete`

const buildBenchmarkContent = (requestedChars: number, scenario: string) => {
  const paragraph =
    'TinyRobot browser benchmark content keeps ordinary prose, Chinese 文本, inline `code`, and a stable marker. '
  const section = `## ${scenario} section\n\n${paragraph}${paragraph}`
  const code = `\n\n\`\`\`ts\nconst benchmarkScenario = '${scenario}'\nconsole.log(benchmarkScenario)\n\`\`\`\n`
  const table = '\n| Name | Value |\n| --- | --- |\n| parser | stable |\n| renderer | measured |\n'
  const marker = markerFor(scenario)
  const prefix = `# R5 browser benchmark ${scenario}\n\n${section}${code}${table}\n`
  const filler = paragraph.repeat(Math.ceil(requestedChars / paragraph.length) + 2)
  return `${prefix}${filler.slice(0, Math.max(0, requestedChars - prefix.length - marker.length))}\n${marker}\n`
}

const buildStreamingContent = (bodyChars: number, scenario: string, finalized: boolean) => {
  const paragraph =
    'TinyRobot streaming append content keeps ordinary prose, Chinese 文本, inline `code`, and stable blocks. '
  const prefix = `# R5 stream benchmark ${scenario}\n\n## ${scenario} section\n\n`
  const body = paragraph.repeat(Math.ceil(bodyChars / paragraph.length) + 1).slice(0, bodyChars)
  return `${prefix}${body}${finalized ? `\n${markerFor(scenario)}\n` : ''}`
}

const readProfiler = async (root: Locator): Promise<StreamSnapshot | undefined> => {
  const raw = await root.getAttribute('data-stream-profiler-debug')
  return raw ? (JSON.parse(raw) as StreamSnapshot) : undefined
}

type LongTaskState = {
  supported: boolean
  tasks: Array<{ startTime: number; duration: number }>
  observer?: PerformanceObserver
}

const resetLongTasks = async (page: Page) => {
  await page.evaluate(() => {
    const target = window as Window & { __trMarkdownR5LongTaskState?: LongTaskState }
    target.__trMarkdownR5LongTaskState?.observer?.disconnect()
    const tasks: Array<{ startTime: number; duration: number }> = []
    const supportedEntryTypes =
      typeof PerformanceObserver === 'undefined' ? undefined : PerformanceObserver.supportedEntryTypes
    if (typeof PerformanceObserver === 'undefined' || !supportedEntryTypes?.includes('longtask')) {
      target.__trMarkdownR5LongTaskState = { supported: false, tasks }
      return
    }

    try {
      const observer = new PerformanceObserver((list) => {
        tasks.push(...list.getEntries().map((entry) => ({ startTime: entry.startTime, duration: entry.duration })))
      })
      observer.observe({ type: 'longtask', buffered: false })
      target.__trMarkdownR5LongTaskState = { supported: true, tasks, observer }
    } catch {
      target.__trMarkdownR5LongTaskState = { supported: false, tasks }
    }
  })
}

const closeLongTasks = async (page: Page) => {
  await page.evaluate(() => {
    const target = window as Window & { __trMarkdownR5LongTaskState?: LongTaskState }
    const state = target.__trMarkdownR5LongTaskState
    state?.observer?.disconnect()
    if (state) state.tasks.length = 0
  })
}

const readLongTasks = async (
  page: Page,
  intervalStartMs: number,
  intervalEndMs: number,
  close: boolean,
): Promise<LongTaskSummary> => {
  return page.evaluate(
    ({ intervalStartMs, intervalEndMs, close }) => {
      const target = window as Window & { __trMarkdownR5LongTaskState?: LongTaskState }
      const state = target.__trMarkdownR5LongTaskState
      if (!state?.supported) {
        if (close) state?.observer?.disconnect()
        if (state) state.tasks.length = 0
        return {
          supported: false,
          intervalStartMs: null,
          intervalEndMs: null,
          entries: null,
          count: null,
          totalMs: null,
        }
      }

      const pending = state.observer?.takeRecords() || []
      state.tasks.push(...pending.map((entry) => ({ startTime: entry.startTime, duration: entry.duration })))
      const entries = state.tasks.filter(
        (entry) => entry.startTime < intervalEndMs && entry.startTime + entry.duration >= intervalStartMs,
      )
      const summary = {
        supported: true,
        intervalStartMs,
        intervalEndMs,
        entries,
        count: entries.length,
        totalMs: entries.reduce((total, task) => total + task.duration, 0),
      }
      if (close) {
        state.observer?.disconnect()
        state.tasks.length = 0
      }
      return summary
    },
    { intervalStartMs, intervalEndMs, close },
  )
}

const collectMeasurement = async (
  page: Page,
  root: Locator,
  scenario: string,
  requestedChars: number,
  sampleIndex: number,
  warmup: boolean,
  completionMs: number,
  completionPhase: 'mount' | 'update',
  finalMarkerMs: number,
  elapsedToFinalizedMs: number | null,
  finalizationWaitMs: number | null,
  intervalStartMs: number,
  markerIntervalEndMs: number,
  finalizationIntervalEndMs: number,
  longTaskToMarker?: LongTaskSummary,
): Promise<BrowserMeasurement> => {
  const markerLongTask = longTaskToMarker || (await readLongTasks(page, intervalStartMs, markerIntervalEndMs, false))
  const finalizationLongTask = await readLongTasks(page, intervalStartMs, finalizationIntervalEndMs, true)
  if (markerLongTask.supported && finalizationLongTask.supported) {
    expect(finalizationLongTask.count).toBeGreaterThanOrEqual(markerLongTask.count || 0)
    for (const markerEntry of markerLongTask.entries || []) {
      expect(finalizationLongTask.entries).toContainEqual(markerEntry)
    }
  }
  const content = await root.textContent()
  const stream = await readProfiler(root)

  return {
    sampleIndex,
    warmup,
    scenario,
    requestedChars,
    actualChars: content?.length || 0,
    domNodeCount: await root.locator('*').count(),
    completionMs,
    finalMarkerMs,
    elapsedToFinalizedMs,
    finalizationWaitMs,
    completionPhase,
    longTaskToMarker: markerLongTask,
    longTaskThroughFinalization: finalizationLongTask,
    stream,
  }
}

const percentile = (values: number[], ratio: number): number => {
  const sorted = [...values].sort((a, b) => a - b)
  if (sorted.length === 0) {
    throw new Error('Cannot calculate a percentile without samples')
  }

  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)]
}

const summarize = (
  scenario: string,
  requestedChars: number,
  measurements: BrowserMeasurement[],
): MeasurementSummary => {
  const summary = (values: number[]) => ({ p50: percentile(values, 0.5), p95: percentile(values, 0.95) })
  const nullableSummary = (values: Array<number | null>) => {
    const supportedValues = values.filter((value): value is number => typeof value === 'number')
    return supportedValues.length > 0
      ? summary(supportedValues)
      : {
          p50: null,
          p95: null,
        }
  }
  const lastStream = measurements[measurements.length - 1]?.stream
  return {
    scenario,
    requestedChars,
    samples: measurements.length,
    completionMs: summary(measurements.map((measurement) => measurement.completionMs)),
    finalMarkerMs: summary(measurements.map((measurement) => measurement.finalMarkerMs)),
    elapsedToFinalizedMs: nullableSummary(measurements.map((measurement) => measurement.elapsedToFinalizedMs)),
    finalizationWaitMs: nullableSummary(measurements.map((measurement) => measurement.finalizationWaitMs)),
    longTaskToMarkerSupported: measurements.every((measurement) => measurement.longTaskToMarker.supported),
    longTaskToMarkerCount: nullableSummary(measurements.map((measurement) => measurement.longTaskToMarker.count)),
    longTaskToMarkerTotalMs: nullableSummary(measurements.map((measurement) => measurement.longTaskToMarker.totalMs)),
    longTaskThroughFinalizationSupported: measurements.every(
      (measurement) => measurement.longTaskThroughFinalization.supported,
    ),
    longTaskThroughFinalizationCount: nullableSummary(
      measurements.map((measurement) => measurement.longTaskThroughFinalization.count),
    ),
    longTaskThroughFinalizationTotalMs: nullableSummary(
      measurements.map((measurement) => measurement.longTaskThroughFinalization.totalMs),
    ),
    actualChars: {
      min: Math.min(...measurements.map((measurement) => measurement.actualChars)),
      max: Math.max(...measurements.map((measurement) => measurement.actualChars)),
    },
    domNodeCount: {
      min: Math.min(...measurements.map((measurement) => measurement.domNodeCount)),
      max: Math.max(...measurements.map((measurement) => measurement.domNodeCount)),
    },
    stream: lastStream,
  }
}

test.describe('TrMarkdown R5 browser performance baseline', () => {
  test.afterEach(async ({ page }) => {
    await closeLongTasks(page)
  })

  test('reports bounded static and streaming measurements', async ({ mount, page }, testInfo: TestInfo) => {
    test.skip(!process.env[BENCHMARK_FLAG], `set ${BENCHMARK_FLAG}=1 to run browser measurements`)
    test.setTimeout(300_000)

    const summaries: MeasurementSummary[] = []
    const rawMeasurements: BrowserMeasurement[] = []

    for (const requestedChars of [10_000, 50_000]) {
      const scenario = `static-${requestedChars}`
      const content = buildBenchmarkContent(requestedChars, scenario)
      const measurements: BrowserMeasurement[] = []
      for (let sampleIndex = 0; sampleIndex < WARMUP_SAMPLES + MEASURED_SAMPLES; sampleIndex += 1) {
        await resetLongTasks(page)
        const startedAt = await page.evaluate(() => performance.now())
        const component = await mount(TrMarkdownStory, {
          props: {
            content,
            streaming: {
              enabled: true,
              active: false,
              profile: { enabled: true, label: 'r5-browser-baseline', maxEvents: 256 },
            },
          },
        })
        const mountCompletedAt = await page.evaluate(() => performance.now())
        await expect(component).toContainText(markerFor(scenario), { timeout: 30_000 })
        const finalMarkerAt = await page.evaluate(() => performance.now())
        const measurement = await collectMeasurement(
          page,
          component,
          scenario,
          requestedChars,
          sampleIndex,
          sampleIndex < WARMUP_SAMPLES,
          mountCompletedAt - startedAt,
          'mount',
          finalMarkerAt - startedAt,
          null,
          null,
          startedAt,
          finalMarkerAt,
          finalMarkerAt,
        )
        rawMeasurements.push(measurement)
        if (sampleIndex >= WARMUP_SAMPLES) measurements.push(measurement)
        await component.unmount()
      }
      summaries.push(summarize(scenario, requestedChars, measurements))
    }
    const streamScenarios = [
      { name: 'stream-append-finalize', scenario: 'stream-append', updateKind: 'append' },
      { name: 'stream-rewrite-finalize', scenario: 'stream-rewrite', updateKind: 'rewrite' },
    ] as const
    for (const streamScenario of streamScenarios) {
      const measurements: BrowserMeasurement[] = []
      for (let sampleIndex = 0; sampleIndex < WARMUP_SAMPLES + MEASURED_SAMPLES; sampleIndex += 1) {
        await resetLongTasks(page)
        const initial =
          streamScenario.updateKind === 'append'
            ? buildStreamingContent(2_000, streamScenario.scenario, false)
            : buildBenchmarkContent(2_000, streamScenario.scenario)
        const next =
          streamScenario.updateKind === 'append'
            ? buildStreamingContent(10_000, streamScenario.scenario, true)
            : buildBenchmarkContent(10_000, `${streamScenario.scenario}-next`)
        const component = await mount(TrMarkdownStory, {
          props: {
            content: initial,
            streaming: {
              enabled: true,
              active: true,
              mode: 'animated',
              preset: 'balanced',
              profile: { enabled: true, label: 'r5-browser-baseline', maxEvents: 256 },
              showCursor: false,
              showTail: true,
            },
          },
        })
        await expect(component).toContainText(
          streamScenario.updateKind === 'append'
            ? `R5 stream benchmark ${streamScenario.scenario}`
            : `R5 browser benchmark ${streamScenario.scenario}`,
          { timeout: 30_000 },
        )
        const startedAt = await page.evaluate(() => performance.now())
        await component.update({
          props: {
            content: next,
            streaming: {
              enabled: true,
              active: true,
              mode: 'animated',
              preset: 'balanced',
              profile: { enabled: true, label: 'r5-browser-baseline', maxEvents: 256 },
              showCursor: false,
              showTail: true,
            },
          },
        })
        const updateCompletedAt = await page.evaluate(() => performance.now())
        await expect(component).toContainText(
          markerFor(
            streamScenario.updateKind === 'append' ? streamScenario.scenario : `${streamScenario.scenario}-next`,
          ),
          {
            timeout: 30_000,
          },
        )
        const finalMarkerAt = await page.evaluate(() => performance.now())
        await component.update({
          props: {
            content: next,
            streaming: {
              enabled: true,
              active: false,
              mode: 'animated',
              preset: 'balanced',
              profile: { enabled: true, label: 'r5-browser-baseline', maxEvents: 256 },
              showCursor: false,
              showTail: true,
            },
          },
        })
        await expect
          .poll(async () => await component.getAttribute('data-stream-state'), { timeout: 30_000 })
          .toBe('finalized')
        await expect
          .poll(async () => (await readProfiler(component))?.finalizeCount ?? 0, { timeout: 30_000 })
          .toBeGreaterThan(0)
        const finalizedAt = await page.evaluate(() => performance.now())
        const measurement = await collectMeasurement(
          page,
          component,
          streamScenario.name,
          next.length,
          sampleIndex,
          sampleIndex < WARMUP_SAMPLES,
          updateCompletedAt - startedAt,
          'update',
          finalMarkerAt - startedAt,
          finalizedAt - startedAt,
          finalizedAt - finalMarkerAt,
          startedAt,
          finalMarkerAt,
          finalizedAt,
        )
        rawMeasurements.push(measurement)
        if (sampleIndex >= WARMUP_SAMPLES) measurements.push(measurement)
        await component.unmount()
      }
      summaries.push(summarize(streamScenario.name, 10_000, measurements))
    }

    await testInfo.attach('r5-markdown-browser-raw-samples.json', {
      body: JSON.stringify(rawMeasurements, null, 2),
      contentType: 'application/json',
    })

    expect(summaries).toHaveLength(4)
    expect(summaries.every((summary) => summary.samples === MEASURED_SAMPLES)).toBe(true)
    expect(summaries.every((summary) => summary.actualChars.min > 0)).toBe(true)
    expect(summaries.every((summary) => summary.domNodeCount.min > 0)).toBe(true)
    expect(summaries.every((summary) => Number.isFinite(summary.finalMarkerMs.p95))).toBe(true)
    const appendStream = summaries.find((summary) => summary.scenario === 'stream-append-finalize')?.stream
    const rewriteStream = summaries.find((summary) => summary.scenario === 'stream-rewrite-finalize')?.stream
    expect(appendStream?.inputAppendChars).toBeGreaterThan(0)
    expect(appendStream?.inputRewriteCount).toBe(0)
    expect(appendStream?.rootCommitUpdateCount).toBeGreaterThan(0)
    expect(appendStream?.finalizeCount).toBeGreaterThan(0)
    expect(rewriteStream?.inputAppendChars).toBe(0)
    expect(rewriteStream?.inputRewriteCount).toBeGreaterThan(0)
    expect(rewriteStream?.rootCommitUpdateCount).toBeGreaterThan(0)
    expect(rewriteStream?.finalizeCount).toBeGreaterThan(0)

    const environment = await page.evaluate(() => ({
      browser: navigator.userAgent,
      devicePixelRatio: window.devicePixelRatio,
      platform: navigator.platform,
      hostNote:
        'Playwright Chromium user agent/platform are reported as observed; platform may be MacIntel on a macOS host even when the runner is not Windows.',
      timeOrigin: performance.timeOrigin,
    }))
    await testInfo.attach('r5-markdown-browser-report.json', {
      body: JSON.stringify(
        {
          environment,
          measurement: `performance.now() from browser context; completionMs is mount/update API completion (not first paint); finalMarkerMs is observed marker text; elapsedToFinalizedMs is total time from stream update start through finalized; finalizationWaitMs is the wait from marker to finalization; ${WARMUP_SAMPLES} warmups + ${MEASURED_SAMPLES} measured samples per scenario; longtask intervals are filtered to each sample and reported as null when unsupported`,
          scope: 'opt-in browser trace; no frozen thresholds or CI gate; not a low-end-device or production guarantee',
          summaries,
        },
        null,
        2,
      ),
      contentType: 'application/json',
    })
  })
})
