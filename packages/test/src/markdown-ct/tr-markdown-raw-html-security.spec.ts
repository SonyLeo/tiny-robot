import { expect, test } from '@playwright/experimental-ct-vue'
import type { Page } from '@playwright/test'
import type { TrMarkdownParserAdapter, TrMarkdownRenderNode } from '../../../components/src/markdown'
import TrMarkdownStory from './TrMarkdown.story.vue'

const hostileRawHtml = `
<div data-raw-html-boundary="hostile">
  <script>window.__tinyRobotRawHtmlPayload = true</script>
  <svg><a xlink:href="javascript:window.__tinyRobotRawHtmlPayload = true">svg link</a></svg>
  <math><mi>x</mi></math>
  <iframe src="javascript:window.__tinyRobotRawHtmlPayload = true"></iframe>
  <object data="data:text/html,<script>window.__tinyRobotRawHtmlPayload = true</script>"></object>
  <form action="javascript:window.__tinyRobotRawHtmlPayload = true">
    <input name="q" onfocus="window.__tinyRobotRawHtmlPayload = true" />
  </form>
  <img src="x" onerror="window.__tinyRobotRawHtmlPayload = true" />
  <a href="java&#x73;cript:window.__tinyRobotRawHtmlPayload = true" onclick="window.__tinyRobotRawHtmlPayload = true">
    unsafe link
  </a>
</div>`

const createInlineHtmlAdapter = (): TrMarkdownParserAdapter => ({
  name: 'raw-html-inline-security-fixture',
  async parse() {
    return [
      {
        type: 'paragraph_open',
        tag: 'p',
        children: [
          {
            type: 'html-inline',
            tag: 'span',
            attrs: {
              class: 'adapter-safe-inline',
              'data-safe-inline': 'true',
              onclick: 'window.__tinyRobotRawHtmlPayload = true',
            },
            children: [{ type: 'text', text: 'safe inline element' }],
          },
          { type: 'text', text: ' ' },
          {
            type: 'html-inline',
            tag: 'a',
            attrs: {
              href: 'java&#x73;cript:window.__tinyRobotRawHtmlPayload = true',
              onmouseover: 'window.__tinyRobotRawHtmlPayload = true',
            },
            children: [{ type: 'text', text: 'unsafe adapter link' }],
          },
          { type: 'text', text: ' ' },
          {
            type: 'html-inline',
            tag: 'script',
            children: [{ type: 'text', text: 'window.__tinyRobotRawHtmlPayload = true' }],
          },
          {
            type: 'html-inline',
            tag: 'iframe',
            attrs: { src: 'data:text/html,adapter-frame' },
            children: [],
          },
          {
            type: 'html-inline',
            tag: 'object',
            attrs: { data: 'data:text/html,adapter-object' },
            children: [],
          },
          { type: 'text', text: ' ' },
          {
            type: 'html-inline-raw',
            text: '<script>window.__tinyRobotRawHtmlPayload = true</script><mark data-safe-raw="true">safe raw</mark>',
          },
        ],
      },
    ] as TrMarkdownRenderNode[]
  },
})

const resetRawHtmlPayload = async (page: Page) => {
  await page.addInitScript(() => {
    ;(window as Window & { __tinyRobotRawHtmlPayload?: boolean }).__tinyRobotRawHtmlPayload = false
  })
  await page.evaluate(() => {
    ;(window as Window & { __tinyRobotRawHtmlPayload?: boolean }).__tinyRobotRawHtmlPayload = false
  })
}

test.describe('TrMarkdown raw HTML security boundaries', () => {
  test('sanitizes executable elements, URI attributes, and event handlers in the host DOM', async ({ mount, page }) => {
    await resetRawHtmlPayload(page)

    const component = await mount(TrMarkdownStory, {
      props: {
        content: hostileRawHtml,
        features: { html: true },
      },
    })
    const boundary = component.locator('[data-raw-html-boundary="hostile"]')
    await expect(boundary).toHaveCount(1)
    await expect(boundary.locator('script, svg, math, iframe, object, embed')).toHaveCount(0)
    const unsafeAttributes = await boundary.locator('*').evaluateAll((elements) =>
      elements.flatMap((element) =>
        Array.from(element.attributes)
          .filter((attribute) => attribute.name.toLowerCase().startsWith('on'))
          .map((attribute) => `${element.tagName.toLowerCase()}.${attribute.name}`),
      ),
    )
    expect(unsafeAttributes).toEqual([])
    await expect(
      boundary.locator('[href*="javascript" i], [src^="javascript:" i], [action^="javascript:" i]'),
    ).toHaveCount(0)
    await expect(boundary.locator('a')).toHaveCount(1)
    await expect(boundary.locator('a')).not.toHaveAttribute('href', /javascript:/i)
    await expect(boundary.locator('img')).toHaveCount(1)
    expect(
      await page.evaluate(() => (window as Window & { __tinyRobotRawHtmlPayload?: boolean }).__tinyRobotRawHtmlPayload),
    ).toBe(false)
  })

  test('sanitizes inline markdown HTML while preserving safe inline semantics', async ({ mount, page }) => {
    await resetRawHtmlPayload(page)

    const component = await mount(TrMarkdownStory, {
      props: {
        content:
          'Safe <span data-safe-markdown="true">inline</span> and <script>window.__tinyRobotRawHtmlPayload = true</script> <iframe src="data:text/html,markdown-frame"></iframe> <object data="data:text/html,markdown-object"></object> <a href="java&#x73;cript:window.__tinyRobotRawHtmlPayload = true" onclick="window.__tinyRobotRawHtmlPayload = true">unsafe</a> <img src="data:image/png;base64,AAAA" onerror="window.__tinyRobotRawHtmlPayload = true">.',
        features: { html: true },
      },
    })
    const safeSpan = component.locator('[data-safe-markdown="true"]')
    await expect(safeSpan).toHaveCount(1)
    await expect(safeSpan).toHaveText('inline')
    const inlineElements = component.locator('.tr-markdown__html-inline')
    const unsafeAttributes = await inlineElements.evaluateAll((elements) =>
      elements.flatMap((element) =>
        Array.from(element.attributes)
          .filter((attribute) => attribute.name.toLowerCase().startsWith('on'))
          .map((attribute) => `${element.tagName.toLowerCase()}.${attribute.name}`),
      ),
    )
    expect(unsafeAttributes).toEqual([])
    await expect(component.locator('a[href*="javascript" i], script, iframe, object')).toHaveCount(0)
    await component.locator('a').filter({ hasText: 'unsafe' }).click()
    await component.locator('img').evaluateAll((elements) => {
      elements.forEach((element) => element.dispatchEvent(new Event('error')))
    })
    expect(
      await page.evaluate(() => (window as Window & { __tinyRobotRawHtmlPayload?: boolean }).__tinyRobotRawHtmlPayload),
    ).toBe(false)
  })

  test('sanitizes html-inline and html-inline-raw nodes from a trusted adapter boundary', async ({ mount, page }) => {
    await resetRawHtmlPayload(page)

    const component = await mount(TrMarkdownStory, {
      props: {
        content: 'adapter inline HTML',
        parser: createInlineHtmlAdapter(),
      },
    })

    await expect(component.locator('[data-safe-inline="true"]')).toHaveText('safe inline element')
    await expect(component.locator('[data-safe-raw="true"]')).toHaveText('safe raw')
    await expect(component.locator('script, iframe, object, svg, math')).toHaveCount(0)
    await expect(component.locator('[href*="javascript" i]')).toHaveCount(0)
    const unsafeAttributes = await component
      .locator('.tr-markdown__html-inline, .tr-markdown__html-inline-raw *')
      .evaluateAll((elements) =>
        elements.flatMap((element) =>
          Array.from(element.attributes)
            .filter((attribute) => attribute.name.toLowerCase().startsWith('on'))
            .map((attribute) => `${element.tagName.toLowerCase()}.${attribute.name}`),
        ),
      )
    expect(unsafeAttributes).toEqual([])
    expect(
      await page.evaluate(() => (window as Window & { __tinyRobotRawHtmlPayload?: boolean }).__tinyRobotRawHtmlPayload),
    ).toBe(false)
  })
})
