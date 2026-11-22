import { expect, test } from '@playwright/experimental-ct-vue'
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

test.describe('TrMarkdown raw HTML security boundaries', () => {
  test('sanitizes executable elements, URI attributes, and event handlers in the host DOM', async ({ mount, page }) => {
    await page.evaluate(() => {
      ;(window as Window & { __tinyRobotRawHtmlPayload?: boolean }).__tinyRobotRawHtmlPayload = false
    })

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
})
