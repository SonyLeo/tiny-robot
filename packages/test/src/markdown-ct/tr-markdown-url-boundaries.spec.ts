import { expect, test } from '@playwright/experimental-ct-vue'
import type { TrMarkdownParserAdapter, TrMarkdownRenderNode } from '../../../components/src/markdown'
import TrMarkdownStory from './TrMarkdown.story.vue'

const unsafeUrls = [
  'javascript:window.__tinyRobotUrlPayload = true',
  'JaVaScRiPt:window.__tinyRobotUrlPayload = true',
  'java&#x73;cript:window.__tinyRobotUrlPayload = true',
  'java&#x3a;script:window.__tinyRobotUrlPayload = true',
  'vbscript:window.__tinyRobotUrlPayload = true',
  'data:text/html,<script>window.__tinyRobotUrlPayload = true</script>',
  'data:image/svg+xml,<svg onload="window.__tinyRobotUrlPayload = true" />',
  '\u0000javascript:window.__tinyRobotUrlPayload = true',
  '\njavascript:window.__tinyRobotUrlPayload = true',
]

const safeUrls = {
  link: ['https://example.com/docs', 'mailto:security@example.com', '/docs/readme', './readme'],
  image: ['https://example.com/image.png', '/images/tiny.png', './tiny.png', 'data:image/png;base64,AAAA'],
  video: ['https://example.com/video.mp4', '/media/video.mp4', './video.mp4'],
}

const createAdapter = (url: string): TrMarkdownParserAdapter => ({
  name: `url-boundary-${url}`,
  async parse() {
    return [
      {
        type: 'paragraph_open',
        tag: 'p',
        children: [
          { type: 'link', tag: 'a', attrs: { href: url }, children: [{ type: 'text', text: 'link' }] },
          { type: 'image', tag: 'img', attrs: { src: url, alt: 'image' } },
          { type: 'video', tag: 'video', attrs: { src: url, poster: url } },
          { type: 'citation', tag: 'sup', attrs: { href: 'citation-1', index: 1, label: '[1]' } },
        ],
      },
    ] as TrMarkdownRenderNode[]
  },
})

test.describe('TrMarkdown URL security boundaries', () => {
  test('rejects dangerous adapter URLs after parser conversion', async ({ mount, page }) => {
    for (const url of unsafeUrls) {
      const component = await mount(TrMarkdownStory, {
        props: {
          parser: createAdapter(url),
          content: 'adapter output',
          citations: [{ url }],
        },
      })
      await page.evaluate(() => {
        ;(window as Window & { __tinyRobotUrlPayload?: boolean }).__tinyRobotUrlPayload = false
      })

      await expect(component.locator('a.tr-markdown__link[href]')).toHaveCount(0)
      await expect(component.locator('[data-citation-trigger="true"][href]')).toHaveCount(0)
      await expect(component.locator('img[src]')).toHaveCount(0)
      await expect(component.locator('video[src], video[poster]')).toHaveCount(0)
      expect(
        await page.evaluate(() => (window as Window & { __tinyRobotUrlPayload?: boolean }).__tinyRobotUrlPayload),
      ).toBe(false)
      await component.unmount()
    }
  })

  test('keeps ordinary link, media, relative and safe raster data URLs', async ({ mount }) => {
    for (const href of safeUrls.link) {
      const component = await mount(TrMarkdownStory, {
        props: { parser: createAdapter(href), content: 'adapter output' },
      })
      await expect(component.locator('a[href]').first()).toHaveAttribute('href', href)
      await component.unmount()
    }

    for (const src of safeUrls.image) {
      const component = await mount(TrMarkdownStory, {
        props: { parser: createAdapter(src), content: 'adapter output' },
      })
      await expect(component.locator('img[src]').first()).toHaveAttribute('src', src)
      await component.unmount()
    }

    for (const src of safeUrls.video) {
      const component = await mount(TrMarkdownStory, {
        props: { parser: createAdapter(src), content: 'adapter output' },
      })
      await expect(component.locator('video[src]').first()).toHaveAttribute('src', src)
      await component.unmount()
    }
  })

  test('does not let componentProps reintroduce dangerous URL attributes', async ({ mount }) => {
    const component = await mount(TrMarkdownStory, {
      props: {
        parser: createAdapter('https://example.com/safe'),
        content: 'adapter output',
        componentProps: {
          link: { href: 'javascript:window.__tinyRobotUrlPayload = true' },
          image: { src: 'data:image/svg+xml,<svg onload=alert(1) />' },
          video: { src: 'vbscript:alert(1)', poster: 'data:image/svg+xml,<svg />' },
          citation: { url: 'javascript:alert(1)' },
        },
        citations: [{ url: 'https://example.com/citation' }],
      },
    })

    await expect(
      component.locator(
        '[href*="javascript" i], [href*="vbscript" i], [src*="javascript" i], [src*="vbscript" i], [poster*="data:image/svg" i]',
      ),
    ).toHaveCount(0)
  })
})
