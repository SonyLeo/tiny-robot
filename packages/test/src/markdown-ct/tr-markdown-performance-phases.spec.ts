import { writeFile } from 'node:fs/promises'
import { expect, test } from '@playwright/experimental-ct-vue'
import type { Locator, Page, TestInfo } from '@playwright/test'
import type { TrMarkdownStreamProfilerSnapshot } from '../../../components/src/markdown/stream/streamProfiler'
import TrMarkdownStory from './TrMarkdown.story.vue'

const PHASE_BENCH_FLAG = 'TINY_ROBOT_MARKDOWN_PHASE_BENCH'
const WARMUP_SAMPLES = 2
const MEASURED_SAMPLES = 20
const SAMPLE_TIMEOUT_MS = 30_000
const scenarios = [
  { operation: 'append', mode: 'basic' },
  { operation: 'append', mode: 'animated' },
  { operation: 'rewrite', mode: 'basic' },
  { operation: 'rewrite', mode: 'animated' },
] as const

type PhaseScenario = (typeof scenarios)[number]
type PhaseName = 'updateToMarker' | 'markerToDeactivateApi' | 'deactivateApiToFinalized'

type LongTaskEntry = {
  duration: number
  startTime: number
}

type LongTaskPhase = {
  crossesBoundaryCount: number | null
  entryIndexes: number[] | null
}

type PhaseIntervals = Record<PhaseName, { endMs: number; startMs: number }>
type PhaseDurations = Record<PhaseName, number>

type PhaseMeasurement = {
  inputSourceLength: number
  api: {
    deactivateCallMs: number
    updateCallMs: number
  }
  completionPhase: 'update'
  finalizedAtMs: number
  renderedTextLength: number
  markerAtMs: number
  markerText: string
  mode: PhaseScenario['mode']
  operation: PhaseScenario['operation']
  phaseDurations: PhaseDurations
  phaseIntervals: PhaseIntervals
  profilerAtFinalized: TrMarkdownStreamProfilerSnapshot | null
  profilerAtMarker: TrMarkdownStreamProfilerSnapshot | null
  sampleIndex: number
  sampleStartedAtMs: number
  warmup: boolean
  longTasks: {
    entries: LongTaskEntry[] | null
    phases: Record<PhaseName, LongTaskPhase>
    supported: boolean
  }
  initialState: {
    pendingCount: number
    state: string | null
  }
  finalState: {
    pendingCount: number
    state: string | null
  }
}

type PhaseSummary = {
  mode: PhaseScenario['mode']
  operation: PhaseScenario['operation']
  samples: number
  inputSourceLength: { max: number; min: number }
  renderedTextLength: { max: number; min: number }
  phaseDurations: Record<PhaseName, { p50: number; p95: number }>
  api: {
    deactivateCallMs: { p50: number; p95: number }
    updateCallMs: { p50: number; p95: number }
  }
  longTaskPhaseEntryCounts: Record<PhaseName, { max: number | null; p50: number | null; p95: number | null }>
  longTaskSupported: boolean
  profiler: {
    markerSnapshots: number
    finalizedSnapshots: number
    markerParseCounts: number[]
    finalizedParseCounts: number[]
  }
}

type LongTaskState = {
  observer?: PerformanceObserver
  tasks: LongTaskEntry[]
  supported: boolean
}

const markerFor = (scenario: PhaseScenario, stage: 'initial' | 'complete') => `R5-phase-${scenario.operation}-${stage}`

const buildInitialContent = (bodyChars: number, scenario: PhaseScenario) => {
  const initialMarker = markerFor(scenario, 'initial')
  const paragraph =
    'TinyRobot phase probe content keeps ordinary prose, Chinese 文本, inline `code`, and stable blocks. '
  const prefix = `# R5 phase ${scenario.operation}\n\n${initialMarker}\n\n## Phase section\n\n`
  const body = paragraph.repeat(Math.ceil(bodyChars / paragraph.length) + 1).slice(0, bodyChars)
  return `${prefix}${body}\n`
}

const buildNextContent = (bodyChars: number, scenario: PhaseScenario, initialContent: string) => {
  const completionMarker = markerFor(scenario, 'complete')
  if (scenario.operation === 'append') {
    const paragraph =
      'TinyRobot phase probe appended content keeps ordinary prose, Chinese 文本, inline `code`, and stable blocks. '
    const additional = paragraph
      .repeat(Math.ceil((bodyChars - 2_000) / paragraph.length) + 1)
      .slice(0, bodyChars - 2_000)
    return `${initialContent}${additional}\n${completionMarker}\n`
  }

  const paragraph =
    'TinyRobot phase probe rewritten content keeps ordinary prose, Chinese 文本, inline `code`, and stable blocks. '
  const body = paragraph.repeat(Math.ceil(bodyChars / paragraph.length) + 1).slice(0, bodyChars)
  return `# R5 phase rewrite replacement\n\n${body}\n${completionMarker}\n`
}

const streamingConfig = (mode: PhaseScenario['mode'], active: boolean, label: string) => ({
  active,
  enabled: true,
  mode,
  preset: 'balanced' as const,
  ...(mode === 'animated' ? { profile: { enabled: true, label, maxEvents: 256 } } : {}),
  showCursor: false,
  showTail: true,
})

const readProfiler = async (root: Locator): Promise<TrMarkdownStreamProfilerSnapshot | null> => {
  const raw = await root.getAttribute('data-stream-profiler-debug')
  return raw ? (JSON.parse(raw) as TrMarkdownStreamProfilerSnapshot) : null
}

const readState = async (root: Locator) => ({
  pendingCount: Number(await root.getAttribute('data-stream-pending-count')) || 0,
  state: await root.getAttribute('data-stream-state'),
})

const startLongTasks = async (page: Page) => {
  await page.evaluate(() => {
    const target = window as Window & { __trMarkdownPhaseLongTasks?: LongTaskState }
    target.__trMarkdownPhaseLongTasks?.observer?.disconnect()
    const tasks: LongTaskEntry[] = []
    const supportedEntryTypes =
      typeof PerformanceObserver === 'undefined' ? undefined : PerformanceObserver.supportedEntryTypes
    if (typeof PerformanceObserver === 'undefined' || !supportedEntryTypes?.includes('longtask')) {
      target.__trMarkdownPhaseLongTasks = { supported: false, tasks }
      return
    }

    try {
      const observer = new PerformanceObserver((list) => {
        tasks.push(...list.getEntries().map((entry) => ({ startTime: entry.startTime, duration: entry.duration })))
      })
      observer.observe({ type: 'longtask', buffered: false })
      target.__trMarkdownPhaseLongTasks = { observer, supported: true, tasks }
    } catch {
      target.__trMarkdownPhaseLongTasks = { supported: false, tasks }
    }
  })
}

const finishLongTasks = async (page: Page) => {
  return page.evaluate(() => {
    const target = window as Window & { __trMarkdownPhaseLongTasks?: LongTaskState }
    const state = target.__trMarkdownPhaseLongTasks
    if (!state) return { entries: null, supported: false }

    if (!state.supported) {
      state.observer?.disconnect()
      return { entries: null, supported: false }
    }

    state.tasks.push(
      ...(state.observer?.takeRecords() || []).map((entry) => ({
        startTime: entry.startTime,
        duration: entry.duration,
      })),
    )
    state.observer?.disconnect()
    return { entries: state.tasks, supported: state.supported }
  })
}

const overlaps = (entry: LongTaskEntry, interval: { endMs: number; startMs: number }) =>
  entry.startTime < interval.endMs && entry.startTime + entry.duration >= interval.startMs

const classifyLongTasks = (entries: LongTaskEntry[] | null, intervals: PhaseIntervals) => {
  const phases = {} as Record<PhaseName, LongTaskPhase>
  for (const [name, interval] of Object.entries(intervals) as Array<[PhaseName, PhaseIntervals[PhaseName]]>) {
    if (!entries) {
      phases[name] = { crossesBoundaryCount: null, entryIndexes: null }
      continue
    }
    const entryIndexes = entries.flatMap((entry, index) => (overlaps(entry, interval) ? [index] : []))
    phases[name] = {
      crossesBoundaryCount: entryIndexes.filter((index) => {
        const entry = entries[index]
        return entry.startTime < interval.startMs || entry.startTime + entry.duration > interval.endMs
      }).length,
      entryIndexes,
    }
  }
  return phases
}

const percentile = (values: number[], ratio: number) => {
  const sorted = [...values].sort((left, right) => left - right)
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)] || 0
}

const summarize = (measurements: PhaseMeasurement[]): PhaseSummary => {
  const summary = (values: number[]) => ({ p50: percentile(values, 0.5), p95: percentile(values, 0.95) })
  const phaseSummary = (name: PhaseName) => summary(measurements.map((sample) => sample.phaseDurations[name]))
  const countSummary = (name: PhaseName) => {
    const values = measurements
      .map((sample) => sample.longTasks.phases[name].entryIndexes)
      .filter((value): value is number[] => Array.isArray(value))
      .map((value) => value.length)
    return values.length ? { ...summary(values), max: Math.max(...values, 0) } : { max: null, p50: null, p95: null }
  }

  return {
    mode: measurements[0]?.mode || 'basic',
    operation: measurements[0]?.operation || 'append',
    samples: measurements.length,
    inputSourceLength: {
      min: Math.min(...measurements.map((sample) => sample.inputSourceLength)),
      max: Math.max(...measurements.map((sample) => sample.inputSourceLength)),
    },
    renderedTextLength: {
      min: Math.min(...measurements.map((sample) => sample.renderedTextLength)),
      max: Math.max(...measurements.map((sample) => sample.renderedTextLength)),
    },
    phaseDurations: {
      updateToMarker: phaseSummary('updateToMarker'),
      markerToDeactivateApi: phaseSummary('markerToDeactivateApi'),
      deactivateApiToFinalized: phaseSummary('deactivateApiToFinalized'),
    },
    api: {
      updateCallMs: summary(measurements.map((sample) => sample.api.updateCallMs)),
      deactivateCallMs: summary(measurements.map((sample) => sample.api.deactivateCallMs)),
    },
    longTaskPhaseEntryCounts: {
      updateToMarker: countSummary('updateToMarker'),
      markerToDeactivateApi: countSummary('markerToDeactivateApi'),
      deactivateApiToFinalized: countSummary('deactivateApiToFinalized'),
    },
    longTaskSupported: measurements.every((sample) => sample.longTasks.supported),
    profiler: {
      markerSnapshots: measurements.filter((sample) => sample.profilerAtMarker).length,
      finalizedSnapshots: measurements.filter((sample) => sample.profilerAtFinalized).length,
      markerParseCounts: measurements
        .map((sample) => sample.profilerAtMarker?.parseCount)
        .filter((value): value is number => typeof value === 'number'),
      finalizedParseCounts: measurements
        .map((sample) => sample.profilerAtFinalized?.parseCount)
        .filter((value): value is number => typeof value === 'number'),
    },
  }
}

test.describe('TrMarkdown R5 performance phase probe', () => {
  test('separates update, marker, and finalization phases', async ({ mount, page }, testInfo: TestInfo) => {
    test.skip(process.env[PHASE_BENCH_FLAG] !== '1', `set ${PHASE_BENCH_FLAG}=1 to run the opt-in browser phase probe`)
    test.setTimeout(300_000)

    const pageErrors: string[] = []
    const onPageError = (error: Error) => pageErrors.push(error.message)
    page.on('pageerror', onPageError)
    const allMeasurements: PhaseMeasurement[] = []
    const summaries: PhaseSummary[] = []
    let environment: Record<string, unknown> = {}

    try {
      for (const scenario of scenarios) {
        const measured: PhaseMeasurement[] = []
        for (let sampleIndex = 0; sampleIndex < WARMUP_SAMPLES + MEASURED_SAMPLES; sampleIndex += 1) {
          const initial = buildInitialContent(2_000, scenario)
          const next = buildNextContent(10_000, scenario, initial)
          if (scenario.operation === 'append') {
            expect(next.startsWith(initial)).toBe(true)
          } else {
            expect(next.startsWith(initial)).toBe(false)
          }
          const component = await mount(TrMarkdownStory, {
            props: {
              content: initial,
              streaming: streamingConfig(scenario.mode, false, `r5-phase-${scenario.operation}-${scenario.mode}`),
            },
          })
          const root = component
          try {
            await expect(root).toContainText(markerFor(scenario, 'initial'), { timeout: SAMPLE_TIMEOUT_MS })
            await expect
              .poll(async () => await root.getAttribute('data-stream-state'), { timeout: SAMPLE_TIMEOUT_MS })
              .toBe('finalized')
            await expect
              .poll(async () => await root.getAttribute('data-stream-pending-count'), { timeout: SAMPLE_TIMEOUT_MS })
              .toBe('0')
            const initialState = await readState(root)
            await component.update({
              props: {
                content: initial,
                streaming: streamingConfig(scenario.mode, true, `r5-phase-${scenario.operation}-${scenario.mode}`),
              },
            })
            await expect
              .poll(async () => await root.getAttribute('data-stream-state'), { timeout: SAMPLE_TIMEOUT_MS })
              .toBe('streaming')
            await page.evaluate(
              () =>
                new Promise<void>((resolve) => {
                  requestAnimationFrame(() => resolve())
                }),
            )
            await startLongTasks(page)
            const sampleStartedAtMs = await page.evaluate(() => performance.now())
            const updateStartedAtMs = await page.evaluate(() => performance.now())
            await component.update({
              props: {
                content: next,
                streaming: streamingConfig(scenario.mode, true, `r5-phase-${scenario.operation}-${scenario.mode}`),
              },
            })
            const updateApiCompletedAtMs = await page.evaluate(() => performance.now())
            await expect(root).toContainText(markerFor(scenario, 'complete'), { timeout: SAMPLE_TIMEOUT_MS })
            const markerAtMs = await page.evaluate(() => performance.now())
            const profilerAtMarker = await readProfiler(root)
            const deactivateStartedAtMs = await page.evaluate(() => performance.now())
            await component.update({
              props: {
                content: next,
                streaming: streamingConfig(scenario.mode, false, `r5-phase-${scenario.operation}-${scenario.mode}`),
              },
            })
            const deactivateApiCompletedAtMs = await page.evaluate(() => performance.now())
            await expect
              .poll(async () => await root.getAttribute('data-stream-state'), { timeout: SAMPLE_TIMEOUT_MS })
              .toBe('finalized')
            await expect
              .poll(async () => await root.getAttribute('data-stream-pending-count'), { timeout: SAMPLE_TIMEOUT_MS })
              .toBe('0')
            const finalizedAtMs = await page.evaluate(() => performance.now())
            const profilerAtFinalized = await readProfiler(root)
            const finalState = await readState(root)
            if (scenario.mode === 'animated') {
              expect(profilerAtFinalized).not.toBeNull()
              if (scenario.operation === 'append') {
                expect(profilerAtFinalized?.inputAppendChars || 0).toBeGreaterThan(0)
                expect(profilerAtFinalized?.inputRewriteCount || 0).toBe(0)
              } else {
                expect(profilerAtFinalized?.inputRewriteCount || 0).toBeGreaterThan(0)
                expect(profilerAtFinalized?.inputAppendChars || 0).toBe(0)
              }
            }
            const longTaskResult = await finishLongTasks(page)
            const phaseIntervals: PhaseIntervals = {
              updateToMarker: { startMs: updateStartedAtMs, endMs: markerAtMs },
              markerToDeactivateApi: { startMs: markerAtMs, endMs: deactivateApiCompletedAtMs },
              deactivateApiToFinalized: { startMs: deactivateApiCompletedAtMs, endMs: finalizedAtMs },
            }
            const measurement: PhaseMeasurement = {
              inputSourceLength: next.length,
              api: {
                updateCallMs: updateApiCompletedAtMs - updateStartedAtMs,
                deactivateCallMs: deactivateApiCompletedAtMs - deactivateStartedAtMs,
              },
              completionPhase: 'update',
              finalizedAtMs,
              renderedTextLength: (await root.textContent())?.length || 0,
              markerAtMs,
              markerText: markerFor(scenario, 'complete'),
              mode: scenario.mode,
              operation: scenario.operation,
              phaseDurations: {
                updateToMarker: markerAtMs - updateStartedAtMs,
                markerToDeactivateApi: deactivateApiCompletedAtMs - markerAtMs,
                deactivateApiToFinalized: finalizedAtMs - deactivateApiCompletedAtMs,
              },
              phaseIntervals,
              profilerAtFinalized: scenario.mode === 'animated' ? profilerAtFinalized : null,
              profilerAtMarker: scenario.mode === 'animated' ? profilerAtMarker : null,
              sampleIndex,
              sampleStartedAtMs,
              warmup: sampleIndex < WARMUP_SAMPLES,
              longTasks: {
                entries: longTaskResult.entries,
                phases: classifyLongTasks(longTaskResult.entries, phaseIntervals),
                supported: longTaskResult.supported,
              },
              initialState,
              finalState,
            }
            allMeasurements.push(measurement)
            if (sampleIndex >= WARMUP_SAMPLES) measured.push(measurement)
          } finally {
            await finishLongTasks(page)
            await component.unmount()
          }
        }
        summaries.push(summarize(measured))
      }
    } finally {
      environment = await page.evaluate(() => ({
        browser: navigator.userAgent,
        devicePixelRatio: window.devicePixelRatio,
        platform: navigator.platform,
        timeOrigin: performance.timeOrigin,
      }))
      const rawPath = testInfo.outputPath('r5-markdown-performance-phases-raw.json')
      const summaryPath = testInfo.outputPath('r5-markdown-performance-phases-summary.json')
      await writeFile(
        rawPath,
        JSON.stringify({ environment, pageErrors, measurements: allMeasurements }, null, 2),
        'utf8',
      )
      await writeFile(
        summaryPath,
        JSON.stringify(
          {
            environment,
            pageErrors,
            scenarios: summaries,
            measurement:
              'Each sample keeps one complete Long Task entry list. Phase entryIndexes may refer to the same task when it crosses a boundary; phase counts and durations must not be added across phases. Basic mode intentionally reports null profiler snapshots because it does not enable the animated profiler. Phase p95 values are computed directly from raw phase durations, never by subtracting p95 values. Long Task entries and phase counts are null when the browser does not support the API.',
            scope: 'Opt-in browser diagnostic; no frozen threshold, production SLO, or leak conclusion.',
          },
          null,
          2,
        ),
        'utf8',
      )
      await testInfo.attach('r5-markdown-performance-phases-raw.json', {
        path: rawPath,
        contentType: 'application/json',
      })
      await testInfo.attach('r5-markdown-performance-phases-summary.json', {
        path: summaryPath,
        contentType: 'application/json',
      })
      page.off('pageerror', onPageError)
    }

    expect(pageErrors).toEqual([])
    expect(summaries).toHaveLength(scenarios.length)
    expect(summaries.every((summary) => summary.samples === MEASURED_SAMPLES)).toBe(true)
    expect(
      summaries
        .filter((summary) => summary.mode === 'animated')
        .every((summary) => summary.profiler.markerSnapshots > 0),
    ).toBe(true)
    expect(
      summaries
        .filter((summary) => summary.mode === 'basic')
        .every((summary) => summary.profiler.markerSnapshots === 0),
    ).toBe(true)
  })
})
