// R6d diagnostic regression coverage. Reproduce with:
// pnpm -F tiny-robot-test exec playwright test -c playwright-markdown-bubble-ct.config.ts --workers=1 --reporter=line src/markdown-ct/bubble-markdown-compat.spec.ts
// Current baseline: 1 passed, 3 failed: content ownership, 320px geometry, and 375px geometry.
// Keep these failures visible until the minimum upstream Bubble patch is integrated; do not skip or xfail.
import { expect, test } from '@playwright/experimental-ct-vue'
import BubbleMarkdownCompatStory from './BubbleMarkdownCompat.story.vue'

const sourceContent = 'Resolver-owned content: **kept**'

const configContent = `A [configured link](https://example.com)


\`\`\`js
const value = 1
\`\`\``

const narrowContent = `A paragraph with a long unbroken token that must wrap inside the real Bubble content renderer: tinyrobot-compatibility-token-0123456789abcdefghijklmnopqrstuvwxyz.

| Column with a deliberately long heading | Another long column |
| --- | --- |
| value-0123456789abcdefghijklmnopqrstuvwxyz | second-value-0123456789abcdefghijklmnopqrstuvwxyz |

\`\`\`typescript
export function longLine() {
  return 'tinyrobot-compatibility-code-line-0123456789abcdefghijklmnopqrstuvwxyz';
}
\`\`\``

test.describe('Bubble Markdown adapter compatibility boundaries', () => {
  test('keeps resolver content authoritative over renderer attributes', async ({ mount }) => {
    const component = await mount(BubbleMarkdownCompatStory, {
      props: {
        content: sourceContent,
        contentAttributes: {
          content: 'Attribute content must not replace resolver content',
          markdown: {
            content: 'Scoped content must not replace resolver content',
          },
        },
      },
    })

    const markdown = component.locator('[data-type="markdown"]')
    await expect(markdown).toContainText('Resolver-owned content: kept')
    await expect(markdown).not.toContainText('must not replace resolver content')
  })

  test('applies scoped markdown props over legacy renderer props and updates them dynamically', async ({ mount }) => {
    const component = await mount(BubbleMarkdownCompatStory, {
      props: {
        content: configContent,
        contentAttributes: {
          link: { target: '_blank' },
          code: { copyable: true },
          markdown: {
            link: { target: '_self' },
            code: { copyable: false },
          },
        },
      },
    })

    const markdown = component.locator('[data-type="markdown"]')
    await expect(markdown.locator('.tr-markdown__link')).toHaveAttribute('target', '_self')
    await expect(markdown.locator('.tr-markdown__copy-button')).toHaveCount(0)

    await component.update({
      props: {
        content: configContent,
        contentAttributes: {
          link: { target: '_self' },
          code: { copyable: false },
          markdown: {
            link: { target: '_blank' },
            code: { copyable: true },
          },
        },
      },
    })

    await expect(markdown.locator('.tr-markdown__link')).toHaveAttribute('target', '_blank')
    await expect(markdown.locator('.tr-markdown__copy-button')).toHaveCount(1)
  })

  for (const width of [320, 375]) {
    test(`keeps long code and tables inside the Bubble geometry at ${width}px`, async ({ mount, page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 })
      const component = await mount(BubbleMarkdownCompatStory, {
        props: { content: narrowContent },
      })

      const bubble = component.locator('.tr-bubble')
      const markdown = component.locator('[data-type="markdown"]')
      await expect(bubble).toBeVisible()
      await expect(markdown.locator('.tr-markdown__table-wrap')).toHaveCount(1)
      await expect(markdown.locator('.tr-markdown__code-block-wrap')).toHaveCount(1)
      await expect(markdown.locator('.tr-markdown__code-block code')).toContainText('tinyrobot-compatibility-code-line')

      const geometry = await page.evaluate(() => {
        const element = document.querySelector<HTMLElement>('[data-testid="bubble-markdown-ct"]')
        if (!element) {
          throw new Error('Bubble Markdown CT root is missing')
        }

        const root = element.getBoundingClientRect()
        const bubble = element.querySelector('.tr-bubble')?.getBoundingClientRect()
        const box = element.querySelector('.tr-bubble__box')?.getBoundingClientRect()
        const content = element.querySelector('.tr-bubble__content')?.getBoundingClientRect()
        const markdown = element.querySelector('[data-type="markdown"]')?.getBoundingClientRect()
        const overflowNodes = Array.from(element.querySelectorAll<HTMLElement>('*'))
          .filter((node) => node.scrollWidth > node.clientWidth + 1)
          .filter(
            (node) =>
              !['tr-markdown__table-wrap', 'tr-markdown__code-block'].some((name) => node.classList.contains(name)),
          )
          .map((node) => ({
            className: node.className,
            clientWidth: node.clientWidth,
            scrollWidth: node.scrollWidth,
          }))

        return {
          rootWidth: root.width,
          bubbleWidth: bubble?.width,
          bubbleRight: bubble?.right,
          boxWidth: box?.width,
          boxRight: box?.right,
          contentWidth: content?.width,
          contentRight: content?.right,
          markdownWidth: markdown?.width,
          markdownRight: markdown?.right,
          overflowNodes,
          documentScrollWidth: document.documentElement.scrollWidth,
          viewportWidth: window.innerWidth,
        }
      })

      await testInfo.attach(`bubble-markdown-geometry-${width}px.json`, {
        body: JSON.stringify(geometry, null, 2),
        contentType: 'application/json',
      })

      expect(geometry.rootWidth).toBeLessThanOrEqual(width)
      expect(geometry.bubbleWidth ?? 0).toBeLessThanOrEqual(width + 1)
      expect(geometry.bubbleRight ?? 0).toBeLessThanOrEqual(width + 1)
      expect(geometry.boxWidth ?? 0).toBeLessThanOrEqual(width + 1)
      expect(geometry.boxRight ?? 0).toBeLessThanOrEqual(width + 1)
      expect(geometry.contentWidth ?? 0).toBeLessThanOrEqual(width + 1)
      expect(geometry.contentRight ?? 0).toBeLessThanOrEqual(width + 1)
      expect(geometry.markdownWidth ?? 0).toBeLessThanOrEqual(width + 1)
      expect(geometry.markdownRight ?? 0).toBeLessThanOrEqual(width + 1)
      expect(geometry.documentScrollWidth).toBeLessThanOrEqual(geometry.viewportWidth + 1)
      expect(geometry.overflowNodes).toEqual([])
    })
  }
})
