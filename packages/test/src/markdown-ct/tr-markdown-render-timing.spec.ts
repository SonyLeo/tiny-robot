import { writeFile } from 'node:fs/promises'
import { expect, test } from '@playwright/experimental-ct-vue'
import type { Locator, Page } from '@playwright/test'
import type { TrMarkdownStreamProfilerSnapshot } from '../../../components/src/markdown/stream/streamProfiler'
import TrMarkdownStory from './TrMarkdown.story.vue'

const RENDER_TIMING_FLAG = 'TINY_ROBOT_MARKDOWN_RENDER_TIMING'
const WARMUP_SAMPLES = 2
const MEASURED_SAMPLES = 5
const SAMPLE_TIMEOUT_MS = 30_000

type DomSample = {
  atMs: number
  rafTimestampMs?: number
  totalNodeCount: number
  streamCharCount: number
  revealedCharCount: number
  animatingCharCount: number
  opacitySamples: Array<{ className: string; opacity: string }>
}

type MarkerObservation = {
  detected: boolean
  atMs: number | null
  dom: DomSample | null
}

type ProbeState = {
  markerPromise: Promise<MarkerObservation>
  nextRafPromise: Promise<DomSample | null>
  observer?: MutationObserver
  markerTimer?: number
  nextRafId?: number
  resolveMarker?: (value: MarkerObservation) => void
  resolveNextRaf?: (value: DomSample | null) => void
}

type ProfilerTiming = Pick<
  TrMarkdownStreamProfilerSnapshot,
  'rootCommitCount' | 'rootCommitLastMs' | 'rootCommitMaxMs' | 'rootCommitUpdateCount'
>

type TimingMeasurement = {
  browser: string
  warmup: boolean
  sampleIndex: number
  inputSourceLength: number
  renderedTextLength: number
  updateStartedAtMs: number
  updateApiCompletedAtMs: number
  updateApiDurationMs: number
  internalMarker: MarkerObservation
  locatorMarkerAtMs: number | null
  locatorMarkerWaitMs: number | null
  markerToLocatorMs: number | null
  nextRaf: DomSample | null
  domAfterLocator: DomSample | null
  streamTailKind: string | null
  streamUpdateKind: string | null
  finalizedAtMs: number
  deactivateApiDurationMs: number
  domAtFinalized: DomSample | null
  profilerAtMarker: ProfilerTiming | null
  profilerAtFinalized: ProfilerTiming | null
  screenshotNote: string
}

type TimingReport = {
  environment: {
    browser: string
    project: string
    platform: string
    devicePixelRatio: number
    timeOrigin: number
  }
  pageErrors: string[]
  sampleErrors: Array<{ error: string; sampleIndex: number }>
  measurements: TimingMeasurement[]
  scope: string
}

const marker = 'R5-phase-rewrite-complete'

const buildInitialContent = () => {
  const paragraph =
    'TinyRobot phase probe content keeps ordinary prose, Chinese 文本, inline `code`, and stable blocks. '
  const body = paragraph.repeat(Math.ceil(2_000 / paragraph.length) + 1).slice(0, 2_000)
  return `# R5 phase rewrite\n\nR5-phase-rewrite-initial\n\n## Phase section\n\n${body}\n`
}

const buildRewriteContent = () => {
  const paragraph =
    'TinyRobot phase probe rewritten content keeps ordinary prose, Chinese 文本, inline `code`, and stable blocks. '
  const body = paragraph.repeat(Math.ceil(10_000 / paragraph.length) + 1).slice(0, 10_000)
  return `# R5 phase rewrite replacement\n\n${body}\n${marker}\n`
}

const streamingConfig = (active: boolean) => ({
  active,
  enabled: true,
  mode: 'animated' as const,
  preset: 'balanced' as const,
  profile: { enabled: true, label: 'r5-render-timing', maxEvents: 256 },
  showCursor: false,
  showTail: true,
})

const readProfilerTiming = async (root: Locator): Promise<ProfilerTiming | null> => {
  const raw = await root.getAttribute('data-stream-profiler-debug')
  if (!raw) return null

  const snapshot = JSON.parse(raw) as TrMarkdownStreamProfilerSnapshot
  return {
    rootCommitCount: snapshot.rootCommitCount,
    rootCommitLastMs: snapshot.rootCommitLastMs,
    rootCommitMaxMs: snapshot.rootCommitMaxMs,
    rootCommitUpdateCount: snapshot.rootCommitUpdateCount,
  }
}

const readDomSample = async (page: Page): Promise<DomSample> =>
  page.evaluate(() => {
    const root = document.querySelector('.tr-markdown-root')
    if (!root) {
      return {
        atMs: performance.now(),
        totalNodeCount: 0,
        streamCharCount: 0,
        revealedCharCount: 0,
        animatingCharCount: 0,
        opacitySamples: [],
      }
    }

    const chars = Array.from(root.querySelectorAll<HTMLElement>('.tr-markdown__stream-char'))
    return {
      atMs: performance.now(),
      totalNodeCount: root.querySelectorAll('*').length,
      streamCharCount: chars.length,
      revealedCharCount: chars.filter((element) => element.classList.contains('tr-markdown__stream-char--revealed'))
        .length,
      animatingCharCount: chars.filter((element) => element.classList.contains('tr-markdown__stream-char--animating'))
        .length,
      opacitySamples: chars.slice(-8).map((element) => ({
        className: element.className,
        // getComputedStyle is intentionally part of this diagnostic and may force style calculation.
        opacity: getComputedStyle(element).opacity,
      })),
    }
  })

const installMarkerProbe = async (page: Page, targetMarker: string) => {
  await page.evaluate((markerText) => {
    const root = document.querySelector('.tr-markdown-root')
    const target = window as Window & { __trMarkdownRenderTiming?: ProbeState }
    if (!root) throw new Error('Missing markdown root for render timing probe')

    let resolveMarker!: (value: MarkerObservation) => void
    let resolveNextRaf!: (value: DomSample | null) => void
    const markerPromise = new Promise<MarkerObservation>((resolve) => {
      resolveMarker = resolve
    })
    const nextRafPromise = new Promise<DomSample | null>((resolve) => {
      resolveNextRaf = resolve
    })
    const state: ProbeState = {
      markerPromise,
      nextRafPromise,
      resolveMarker,
      resolveNextRaf,
    }

    const finishWithoutMarker = () => {
      if (state.markerTimer !== undefined) window.clearTimeout(state.markerTimer)
      state.observer?.disconnect()
      state.resolveMarker?.({ detected: false, atMs: null, dom: null })
      state.resolveNextRaf?.(null)
      state.resolveMarker = undefined
      state.resolveNextRaf = undefined
    }

    const sampleDom = (atMs: number, rafTimestampMs?: number): DomSample => {
      const chars = Array.from(root.querySelectorAll<HTMLElement>('.tr-markdown__stream-char'))
      return {
        atMs,
        rafTimestampMs,
        totalNodeCount: root.querySelectorAll('*').length,
        streamCharCount: chars.length,
        revealedCharCount: chars.filter((element) => element.classList.contains('tr-markdown__stream-char--revealed'))
          .length,
        animatingCharCount: chars.filter((element) => element.classList.contains('tr-markdown__stream-char--animating'))
          .length,
        opacitySamples: chars.slice(-8).map((element) => ({
          className: element.className,
          // getComputedStyle is intentionally part of this diagnostic and may force style calculation.
          opacity: getComputedStyle(element).opacity,
        })),
      }
    }

    const observeMarker = () => {
      if ((root.textContent || '').includes(markerText)) {
        // Record the browser timestamp before any DOM counting or style sampling.
        const atMs = performance.now()
        const dom = sampleDom(atMs)
        state.observer?.disconnect()
        if (state.markerTimer !== undefined) window.clearTimeout(state.markerTimer)
        state.resolveMarker?.({ detected: true, atMs, dom })
        state.resolveMarker = undefined
        state.nextRafId = requestAnimationFrame((rafTimestampMs) => {
          const rafDom = sampleDom(performance.now(), rafTimestampMs)
          state.resolveNextRaf?.(rafDom)
          state.resolveNextRaf = undefined
        })
      }
    }

    state.observer = new MutationObserver(observeMarker)
    state.observer.observe(root, { childList: true, characterData: true, subtree: true })
    state.markerTimer = window.setTimeout(finishWithoutMarker, 30_000)
    target.__trMarkdownRenderTiming = state
    observeMarker()
  }, targetMarker)
}

const cleanupMarkerProbe = async (page: Page) => {
  await page.evaluate(() => {
    const target = window as Window & { __trMarkdownRenderTiming?: ProbeState }
    const state = target.__trMarkdownRenderTiming
    if (!state) return

    state.observer?.disconnect()
    if (state.markerTimer !== undefined) window.clearTimeout(state.markerTimer)
    if (state.nextRafId !== undefined) cancelAnimationFrame(state.nextRafId)
    state.resolveMarker?.({ detected: false, atMs: null, dom: null })
    state.resolveNextRaf?.(null)
    delete target.__trMarkdownRenderTiming
  })
}

test.describe('TrMarkdown render timing diagnostic', () => {
  test('separates internal marker, RAF, and locator timing for animated rewrite', async ({ mount, page }, testInfo) => {
    test.skip(
      process.env[RENDER_TIMING_FLAG] !== '1',
      `set ${RENDER_TIMING_FLAG}=1 to run the opt-in render timing diagnostic`,
    )
    test.setTimeout(180_000)

    const pageErrors: string[] = []
    const onPageError = (error: Error) => pageErrors.push(error.message)
    page.on('pageerror', onPageError)
    const measurements: TimingMeasurement[] = []
    const sampleErrors: Array<{ error: string; sampleIndex: number }> = []
    const initial = buildInitialContent()
    const next = buildRewriteContent()
    expect(next.length).toBe(10_059)
    const browser = testInfo.project.name
    const browserSafeName = browser.replace(/[^a-zA-Z0-9_-]+/g, '_')
    let environment: TimingReport['environment'] = {
      browser: '',
      project: browser,
      platform: '',
      devicePixelRatio: 0,
      timeOrigin: 0,
    }

    try {
      for (let sampleIndex = 0; sampleIndex < WARMUP_SAMPLES + MEASURED_SAMPLES; sampleIndex += 1) {
        const component = await mount(TrMarkdownStory, {
          props: { content: initial, streaming: streamingConfig(false) },
        })
        const root = component
        try {
          await expect(root).toContainText('R5-phase-rewrite-initial', { timeout: SAMPLE_TIMEOUT_MS })
          await expect
            .poll(async () => await root.getAttribute('data-stream-state'), { timeout: SAMPLE_TIMEOUT_MS })
            .toBe('finalized')
          await expect
            .poll(async () => await root.getAttribute('data-stream-pending-count'), { timeout: SAMPLE_TIMEOUT_MS })
            .toBe('0')
          expect((await root.getAttribute('data-stream-pending-count')) || '0').toBe('0')

          await component.update({ props: { content: initial, streaming: streamingConfig(true) } })
          await expect
            .poll(async () => await root.getAttribute('data-stream-state'), { timeout: SAMPLE_TIMEOUT_MS })
            .toBe('streaming')
          await page.evaluate(
            () =>
              new Promise<void>((resolve) => {
                requestAnimationFrame(() => resolve())
              }),
          )
          await installMarkerProbe(page, marker)

          const updateStartedAtMs = await page.evaluate(() => performance.now())
          await component.update({ props: { content: next, streaming: streamingConfig(true) } })
          const updateApiCompletedAtMs = await page.evaluate(() => performance.now())

          const internalObservationPromise = page.evaluate(() => {
            const target = window as Window & { __trMarkdownRenderTiming?: ProbeState }
            return target.__trMarkdownRenderTiming?.markerPromise || Promise.resolve(null)
          })
          const nextRafPromise = page.evaluate(() => {
            const target = window as Window & { __trMarkdownRenderTiming?: ProbeState }
            return target.__trMarkdownRenderTiming?.nextRafPromise || Promise.resolve(null)
          })
          const locatorObservationPromise = (async () => {
            await expect(root).toContainText(marker, { timeout: SAMPLE_TIMEOUT_MS })
            return page.evaluate(() => performance.now())
          })()
          const [internalMarkerResult, nextRaf, locatorMarkerAtMs] = await Promise.all([
            internalObservationPromise,
            nextRafPromise,
            locatorObservationPromise,
          ])
          const internalMarker: MarkerObservation = internalMarkerResult || { detected: false, atMs: null, dom: null }
          expect(internalMarker.detected).toBe(true)
          expect(internalMarker.atMs).not.toBeNull()
          expect(nextRaf).not.toBeNull()
          if (internalMarker.atMs !== null && nextRaf) {
            expect(nextRaf.atMs).toBeGreaterThanOrEqual(internalMarker.atMs)
          }
          const profilerAtMarker = await readProfilerTiming(root)
          const domAfterLocator = await readDomSample(page)
          const streamTailKind = await root.getAttribute('data-stream-tail-kind')
          const streamUpdateKind = await root.getAttribute('data-stream-update-kind')
          let screenshotNote = 'No screenshot: warmup sample.'
          if (sampleIndex === WARMUP_SAMPLES + MEASURED_SAMPLES - 1) {
            await component.screenshot({ path: testInfo.outputPath(`render-timing-${browserSafeName}-marker.png`) })
            screenshotNote =
              'The marker screenshot was captured after internal marker/RAF observation; asynchronous capture does not represent the exact mutation timestamp.'
          }

          const deactivateStartedAtMs = await page.evaluate(() => performance.now())
          await component.update({ props: { content: next, streaming: streamingConfig(false) } })
          const deactivateApiCompletedAtMs = await page.evaluate(() => performance.now())
          await expect
            .poll(async () => await root.getAttribute('data-stream-state'), { timeout: SAMPLE_TIMEOUT_MS })
            .toBe('finalized')
          await expect
            .poll(async () => await root.getAttribute('data-stream-pending-count'), { timeout: SAMPLE_TIMEOUT_MS })
            .toBe('0')
          const finalizedAtMs = await page.evaluate(() => performance.now())
          const domAtFinalized = await readDomSample(page)
          const profilerAtFinalized = await readProfilerTiming(root)
          const renderedTextLength = (await root.textContent())?.length || 0

          if (sampleIndex === WARMUP_SAMPLES + MEASURED_SAMPLES - 1) {
            await component.screenshot({ path: testInfo.outputPath(`render-timing-${browserSafeName}-finalized.png`) })
            screenshotNote += ' The finalized screenshot was captured after finalized; it is also asynchronous.'
          }

          measurements.push({
            browser,
            warmup: sampleIndex < WARMUP_SAMPLES,
            sampleIndex,
            inputSourceLength: next.length,
            renderedTextLength,
            updateStartedAtMs,
            updateApiCompletedAtMs,
            updateApiDurationMs: updateApiCompletedAtMs - updateStartedAtMs,
            internalMarker,
            locatorMarkerAtMs,
            locatorMarkerWaitMs: locatorMarkerAtMs - updateStartedAtMs,
            markerToLocatorMs: internalMarker.atMs === null ? null : locatorMarkerAtMs - internalMarker.atMs,
            nextRaf,
            domAfterLocator,
            streamTailKind,
            streamUpdateKind,
            finalizedAtMs,
            deactivateApiDurationMs: deactivateApiCompletedAtMs - deactivateStartedAtMs,
            domAtFinalized,
            profilerAtMarker,
            profilerAtFinalized,
            screenshotNote,
          })
        } catch (error) {
          sampleErrors.push({ sampleIndex, error: error instanceof Error ? error.message : String(error) })
          throw error
        } finally {
          await cleanupMarkerProbe(page)
          await component.unmount()
        }
      }
    } finally {
      environment = await page.evaluate(() => ({
        browser: navigator.userAgent,
        project: '',
        platform: navigator.platform,
        devicePixelRatio: window.devicePixelRatio,
        timeOrigin: performance.timeOrigin,
      }))
      environment.project = browser
      const report: TimingReport = {
        environment,
        pageErrors,
        sampleErrors,
        measurements,
        scope:
          'Opt-in diagnostic only: 2 warmups + 5 measured samples using the same rewrite fixture source and marker relationship as the phase probe, with different internal-marker, RAF, locator, and DOM instrumentation. It must not be compared as an identical timing experiment with the phase probe. Internal mutation time is recorded before DOM counting; getComputedStyle opacity samples may force style calculation. Locator timing, screenshots, and DOM counts are observations, not user-visible latency or SLO claims.',
      }
      const reportPath = testInfo.outputPath('r5-markdown-render-timing-raw.json')
      await writeFile(reportPath, JSON.stringify(report, null, 2), 'utf8')
      await testInfo.attach('r5-markdown-render-timing-raw.json', {
        path: reportPath,
        contentType: 'application/json',
      })
      await cleanupMarkerProbe(page)
      page.off('pageerror', onPageError)
    }

    expect(pageErrors).toEqual([])
    expect(measurements.filter((measurement) => !measurement.warmup)).toHaveLength(MEASURED_SAMPLES)
  })
})
