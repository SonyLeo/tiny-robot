import { expect, test } from '@playwright/experimental-ct-vue'
import type { Page } from '@playwright/test'
import type { TrMarkdownParserAdapter, TrMarkdownRenderNode } from '../../../components/src/markdown/index.type'
import TrMarkdownStory from './TrMarkdown.story.vue'

const paragraph = (text: string): TrMarkdownRenderNode => ({
  type: 'paragraph_open',
  tag: 'p',
  children: [{ type: 'text', text }],
})

const installFailureListeners = async (page: Page) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.evaluate(() => {
    window.addEventListener('unhandledrejection', (event) => {
      const rejections = ((
        window as Window & { __markdownUnhandledRejections?: string[] }
      ).__markdownUnhandledRejections ||= [])
      rejections.push(event.reason instanceof Error ? event.reason.message : String(event.reason))
    })
  })

  return {
    assertClean: async () => {
      expect(pageErrors).toEqual([])
      await expect
        .poll(() =>
          page.evaluate(
            () => (window as Window & { __markdownUnhandledRejections?: string[] }).__markdownUnhandledRejections || [],
          ),
        )
        .toEqual([])
    },
  }
}

const readDeferredParser = () => {
  const requests: Array<{
    source: string
    resolve: (nodes: TrMarkdownRenderNode[]) => void
    reject: (reason?: unknown) => void
  }> = []
  const parser: TrMarkdownParserAdapter = {
    name: 'parser-failure-deferred',
    parse(source) {
      return new Promise((resolve, reject) => {
        requests.push({ source, resolve, reject })
      })
    },
  }

  return { parser, requests }
}

test.describe('TrMarkdown parser failure contracts', () => {
  test('renders the current source as escaped text after a current async rejection and recovers', async ({
    mount,
    page,
  }) => {
    const listeners = await installFailureListeners(page)
    const deferred = readDeferredParser()
    const component = await mount(TrMarkdownStory, {
      props: { content: 'initial success', parser: deferred.parser },
    })

    await expect.poll(() => deferred.requests.length).toBe(1)
    deferred.requests[0].resolve([paragraph('initial success')])
    await expect(component).toHaveAttribute('data-stream-parse-count', '1')
    await expect(component).toContainText('initial success')

    const rejectedSource = '<script>current source</script>'
    await component.update({ props: { content: rejectedSource } })
    await expect.poll(() => deferred.requests.length).toBe(2)
    deferred.requests[1].reject(new Error('current parser rejection'))

    await expect(component).toHaveText(rejectedSource)
    await expect(component.locator('script')).toHaveCount(0)
    await expect(component).toHaveAttribute('data-stream-parse-count', '1')
    await listeners.assertClean()

    await component.update({ props: { content: 'recovered success' } })
    await expect.poll(() => deferred.requests.length).toBe(3)
    deferred.requests[2].resolve([paragraph('recovered success')])
    await expect(component).toContainText('recovered success')
    await expect(component).toHaveAttribute('data-stream-parse-count', '2')
    await listeners.assertClean()
  })

  test('renders escaped text after a synchronous parser throw and recovers', async ({ mount, page }) => {
    const listeners = await installFailureListeners(page)
    const parser: TrMarkdownParserAdapter = {
      name: 'parser-failure-sync',
      parse(source) {
        if (source === 'throw now') {
          throw new Error('synchronous parser failure')
        }

        return Promise.resolve([paragraph(source)])
      },
    }
    const component = await mount(TrMarkdownStory, {
      props: { content: 'throw now', parser },
    })

    await expect(component).toHaveText('throw now')
    await expect(component).toHaveAttribute('data-stream-parse-count', '0')
    await listeners.assertClean()

    await component.update({ props: { content: 'normal again' } })
    await expect(component).toContainText('normal again')
    await expect(component).toHaveAttribute('data-stream-parse-count', '1')
    await listeners.assertClean()
  })

  test('ignores a stale rejection after the latest request succeeds', async ({ mount, page }) => {
    const listeners = await installFailureListeners(page)
    const deferred = readDeferredParser()
    const component = await mount(TrMarkdownStory, {
      props: { content: 'initial success', parser: deferred.parser },
    })

    await expect.poll(() => deferred.requests.length).toBe(1)
    deferred.requests[0].resolve([paragraph('initial success')])
    await expect(component).toHaveAttribute('data-stream-parse-count', '1')

    await component.update({ props: { content: 'stale source' } })
    await expect.poll(() => deferred.requests.length).toBe(2)
    await component.update({ props: { content: 'latest source' } })
    await expect.poll(() => deferred.requests.length).toBe(3)

    deferred.requests[2].resolve([paragraph('latest result')])
    await expect(component).toContainText('latest result')
    deferred.requests[1].reject(new Error('stale parser rejection'))
    await expect(component).toContainText('latest result')
    await expect(component).not.toContainText('stale source')
    await expect(component).toHaveAttribute('data-stream-parse-count', '2')
    await listeners.assertClean()
  })

  test('does not write after unmount when the current parser rejects', async ({ mount, page }) => {
    const listeners = await installFailureListeners(page)
    const deferred = readDeferredParser()
    const component = await mount(TrMarkdownStory, {
      props: { content: 'will unmount', parser: deferred.parser },
    })

    await expect.poll(() => deferred.requests.length).toBe(1)
    await component.unmount()
    deferred.requests[0].reject(new Error('unmounted parser rejection'))
    await listeners.assertClean()
  })
})
