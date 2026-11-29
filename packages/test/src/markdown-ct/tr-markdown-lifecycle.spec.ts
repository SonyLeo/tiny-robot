import { expect, test } from '@playwright/experimental-ct-vue'
import type { Locator } from '@playwright/test'
import TrMarkdownLifecycleStory from './TrMarkdownLifecycle.story.vue'

type LifecycleInstance = { active: boolean; content: string; id: string }
const ids = ['alpha', 'bravo', 'charlie', 'delta'] as const
const contentFor = (id: string, marker: string) => `# ${id} ${marker}\n\n${id}-marker-${marker}`
const createInstances = (marker: string, active = false): LifecycleInstance[] =>
  ids.map((id) => ({ active, content: contentFor(id, marker), id }))
const instanceRoot = (component: Locator, id: string) =>
  component.locator(`[data-instance-id="${id}"] .tr-markdown-root`)

const readRootState = async (root: Locator) => {
  const rawSnapshot = await root.getAttribute('data-stream-snapshot')
  const snapshot = rawSnapshot ? JSON.parse(rawSnapshot) : null
  if (snapshot) delete snapshot.profilerEventCount
  return {
    parseCount: await root.getAttribute('data-stream-parse-count'),
    pendingCount: await root.getAttribute('data-stream-pending-count'),
    resetCount: await root.getAttribute('data-stream-reset-count'),
    rewriteCount: await root.getAttribute('data-stream-rewrite-count'),
    snapshot,
    text: await root.textContent(),
  }
}

const readAllStates = async (component: Locator) =>
  Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await readRootState(instanceRoot(component, id))])))

test.describe('TrMarkdown lifecycle contracts', () => {
  test('isolates four streaming instances across append, rewrite, finalize, unmount, and remount', async ({
    mount,
  }) => {
    const initial = createInstances('initial')
    let currentInstances = initial
    const component = await mount(TrMarkdownLifecycleStory, { props: { instances: initial } })
    const roots = Object.fromEntries(ids.map((id) => [id, instanceRoot(component, id)])) as Record<
      (typeof ids)[number],
      Locator
    >
    const waitFinalized = async (waitIds: readonly string[] = ids) => {
      for (const id of waitIds) {
        await expect(roots[id as (typeof ids)[number]]).toHaveAttribute('data-stream-state', 'finalized', {
          timeout: 12_000,
        })
      }
    }

    try {
      for (const id of ids) {
        await expect(roots[id]).toHaveAttribute('data-stream-state', 'finalized', { timeout: 12_000 })
        await expect(roots[id]).toHaveAttribute('data-stream-pending-count', '0')
        await expect(roots[id]).toContainText(`${id}-marker-initial`)
      }
      const initialStates = await readAllStates(component)

      const alphaAppended = `${initial[0].content}\n\nalpha-appended`
      currentInstances = currentInstances.map((item) =>
        item.id === 'alpha' ? { ...item, active: true, content: alphaAppended } : item,
      )
      await component.update({
        props: {
          instances: currentInstances,
        },
      })
      await expect(roots.alpha).toContainText('alpha-appended')
      await expect(roots.alpha).toHaveAttribute('data-stream-state', 'streaming')
      await waitFinalized(['bravo', 'charlie', 'delta'])
      for (const id of ids.slice(1)) {
        expect(await readRootState(roots[id])).toEqual(initialStates[id])
        await expect(roots[id]).not.toContainText('alpha-appended')
      }

      currentInstances = currentInstances.map((item) => (item.id === 'alpha' ? { ...item, active: false } : item))
      await component.update({ props: { instances: currentInstances } })
      await expect(roots.alpha).toHaveAttribute('data-stream-state', 'finalized', { timeout: 12_000 })
      await expect(roots.alpha).toHaveAttribute('data-stream-pending-count', '0')
      const afterAlpha = await readAllStates(component)

      const bravoAppended = `${initial[1].content}\n\nbravo-appended`
      currentInstances = currentInstances.map((item) =>
        item.id === 'bravo' ? { ...item, active: true, content: bravoAppended } : item,
      )
      await component.update({ props: { instances: currentInstances } })
      await expect(roots.bravo).toContainText('bravo-appended')
      await expect(roots.bravo).toHaveAttribute('data-stream-state', 'streaming')
      await waitFinalized(['alpha', 'charlie', 'delta'])
      for (const id of ['alpha', 'charlie', 'delta'] as const) {
        expect(await readRootState(roots[id])).toEqual(afterAlpha[id])
        await expect(roots[id]).not.toContainText('bravo-appended')
      }

      const charlieRewrite = '## charlie rewritten\n\ncharlie-rewrite-marker'
      currentInstances = currentInstances.map((item) =>
        item.id === 'charlie' ? { ...item, active: true, content: charlieRewrite } : item,
      )
      await component.update({ props: { instances: currentInstances } })
      await expect(roots.charlie).toContainText('charlie-rewrite-marker')
      await expect(roots.charlie).not.toContainText('charlie-marker-initial')
      await expect(roots.charlie).toHaveAttribute('data-stream-rewrite-count', '1')
      await waitFinalized(['alpha', 'delta'])
      for (const id of ['alpha', 'bravo', 'delta'] as const)
        await expect(roots[id]).not.toContainText('charlie-rewrite-marker')

      currentInstances = currentInstances.map((item) => ({ ...item, active: false }))
      await component.update({ props: { instances: currentInstances } })
      for (const id of ids) {
        await expect(roots[id]).toHaveAttribute('data-stream-state', 'finalized', { timeout: 12_000 })
        await expect(roots[id]).toHaveAttribute('data-stream-pending-count', '0')
      }
      await expect(roots.alpha).toContainText('alpha-appended')
      await expect(roots.bravo).toContainText('bravo-appended')
      await expect(roots.charlie).toContainText('charlie-rewrite-marker')

      const pendingDelta = `${contentFor('delta', 'pending-unmount')}\n\n${Array.from({ length: 5 }, (_, i) => `delta-long-tail-${i} ${'x'.repeat(160)}`).join('\n\n')}`
      currentInstances = currentInstances.map((item) =>
        item.id === 'delta' ? { ...item, active: true, content: pendingDelta } : item,
      )
      await component.update({ props: { instances: currentInstances } })
      await expect(roots.delta).toHaveAttribute('data-stream-state', 'streaming')
      await expect(roots.delta).not.toHaveAttribute('data-stream-state', 'finalized')
      await expect(roots.delta).toHaveAttribute('data-stream-pending-count', /[1-9]/)
    } finally {
      await component.unmount()
    }
    await expect(component.locator('.tr-markdown-root')).toHaveCount(0)

    const remounted = await mount(TrMarkdownLifecycleStory, { props: { instances: createInstances('remounted') } })
    try {
      for (const id of ids) {
        const root = instanceRoot(remounted, id)
        await expect(root).toHaveAttribute('data-stream-state', 'finalized', { timeout: 12_000 })
        await expect(root).toHaveAttribute('data-stream-pending-count', '0')
        await expect(root).toHaveAttribute('data-stream-reset-count', '0')
        await expect(root).toContainText(`${id}-marker-remounted`)
        await expect(root).not.toContainText('pending-unmount')
      }
    } finally {
      await remounted.unmount()
    }
  })
})
