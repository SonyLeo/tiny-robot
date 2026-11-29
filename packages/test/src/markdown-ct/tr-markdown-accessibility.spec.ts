import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/experimental-ct-vue'
import type { Page } from '@playwright/test'
import TrMarkdownStory from './TrMarkdown.story.vue'
import TrMarkdownAccessibilityStory from './TrMarkdownAccessibility.story.vue'

const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

const content = `# Accessible Markdown

Readable paragraph with a [regular link](https://example.test/ordinary), a citation[1], a footnote[^note], and \`inline code\`.

| Name | Value |
| --- | --- |
| status | ready |

![A small green square](${pixel} "A small green square")

\`\`\`text
copyable source
\`\`\`

[^note]: A short footnote with a return link.

`

const mermaidErrorContent = `\`\`\`mermaid
flowchart TD
  Start -->
\`\`\``

const mathErrorContent = `$$
\\frac{1}{
$$`

const mathReadyContent = `Inline math $E = mc^2$ remains readable.

$$
\\int_0^1 x^2\\,dx = \\frac{1}{3}
$$`

const alertsContent = `> [!NOTE]
> A note remains informative.

> [!WARNING]
> A warning remains perceivable.`

const scanMarkdown = async (page: Page) => {
  return new AxeBuilder({ page }).include('.tr-markdown-root').analyze()
}

test.describe('TrMarkdown accessibility contracts', () => {
  for (const colorMode of ['light', 'dark'] as const) {
    test(`has no axe violations for the ${colorMode} semantic surface and link hover state`, async ({
      mount,
      page,
    }) => {
      const component = await mount(TrMarkdownAccessibilityStory, {
        props: {
          citations: [
            { summary: 'Example source summary', title: 'Example source', url: 'https://example.test/source' },
          ],
          colorMode,
          content,
          features: { footnotes: true, imageGallery: { enabled: true } },
        },
      })
      await expect(page.locator('html')).toHaveAttribute('data-tr-color-mode', colorMode)
      const results = await scanMarkdown(page)
      expect(results.violations, `${colorMode} markdown violations`).toEqual([])
      try {
        await component.locator('a.tr-markdown__link[href]').first().hover()
        const regularLinkHoverResults = await scanMarkdown(page)
        expect(regularLinkHoverResults.violations, `${colorMode} regular link hover violations`).toEqual([])
        await component.locator('[data-citation-trigger="true"]').hover()
        const hoverResults = await scanMarkdown(page)
        expect(hoverResults.violations, `${colorMode} link hover violations`).toEqual([])
      } finally {
        await component.unmount()
      }
    })
  }

  test('keeps code copy, citations, footnotes, and image controls named', async ({ mount, page }) => {
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async () => undefined },
      })
    })

    const component = await mount(TrMarkdownAccessibilityStory, {
      props: {
        citations: [{ summary: 'Example source summary', title: 'Example source', url: 'https://example.test/source' }],
        content,
        features: { footnotes: true, imageGallery: { enabled: true } },
      },
    })

    await expect(component.getByRole('button', { name: 'Copy code' })).toHaveCount(1)
    await expect(component.getByRole('button', { name: 'Preview image: A small green square' })).toHaveCount(1)
    await expect(component.getByRole('link', { name: 'Jump to footnote [1]' })).toHaveCount(1)
    const citation = component.locator('[data-citation-trigger="true"]').first()
    await expect(citation).toHaveAttribute('aria-label', 'Open citation [1]')

    const copyButton = component.getByRole('button', { name: 'Copy code' })
    await copyButton.click()
    await expect(component.getByRole('status')).toHaveText('Copied')
  })

  test('preserves private Markdown link overrides without changing the public link token', async ({ mount, page }) => {
    const component = await mount(TrMarkdownAccessibilityStory, {
      props: {
        citations: [{ summary: 'Example source summary', title: 'Example source', url: 'https://example.test/source' }],
        content,
      },
    })
    const surface = page.locator('.tr-markdown-accessibility-surface')
    const publicTokenBefore = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--tr-text-link').trim(),
    )
    await surface.evaluate((element) => {
      element.style.setProperty('--tr-markdown-link-color', 'rgb(1, 2, 3)')
      element.style.setProperty('--tr-markdown-link-hover-color', 'rgb(4, 5, 6)')
    })

    const regularLink = component.locator('a.tr-markdown__link[href]').first()
    const citation = component.locator('[data-citation-trigger="true"]').first()
    await expect(regularLink).toHaveCSS('color', 'rgb(1, 2, 3)')
    await expect(citation).toHaveCSS('color', 'rgb(1, 2, 3)')
    await regularLink.hover()
    await expect(regularLink).toHaveCSS('color', 'rgb(4, 5, 6)')
    await citation.hover()
    await expect(citation).toHaveCSS('color', 'rgb(4, 5, 6)')
    await expect
      .poll(() =>
        page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tr-text-link').trim()),
      )
      .toBe(publicTokenBefore)
    await component.unmount()
  })

  test('scans the named gallery dialog after opening and preserves its focusable controls', async ({ mount, page }) => {
    const component = await mount(TrMarkdownStory, {
      props: {
        content,
        features: { imageGallery: { enabled: true } },
      },
    })

    const trigger = component.getByRole('button', { name: 'Preview image: A small green square' })
    const gallery = page.locator('[data-image-gallery="true"]')
    try {
      await trigger.focus()
      await trigger.press('Enter')
      await expect(gallery).toHaveRole('dialog')
      await expect(gallery).toHaveAttribute('aria-modal', 'true')
      await expect(gallery).toHaveAccessibleName('Image gallery preview (1 / 1)')
      await expect(gallery.getByRole('button', { name: 'Close image gallery' })).toBeFocused()

      const results = await new AxeBuilder({ page }).include('[data-image-gallery="true"]').analyze()
      expect(results.violations, 'gallery dialog violations').toEqual([])
    } finally {
      if (await gallery.count()) {
        await page.keyboard.press('Escape')
      }
      await expect(gallery).toHaveCount(0)
    }
    await expect(trigger).toBeFocused()
  })

  test('scans ready inline and block math and validates alert roles', async ({ mount, page }) => {
    const math = await mount(TrMarkdownStory, {
      props: { content: mathReadyContent, features: { math: { enabled: true } } },
    })
    try {
      await expect(math.locator('[data-math-display="inline"]')).toHaveAttribute('data-math-state', 'ready', {
        timeout: 20000,
      })
      await expect(math.locator('[data-math-display="block"]')).toHaveAttribute('data-math-state', 'ready', {
        timeout: 20000,
      })
      await expect(math.locator('[data-math-display="inline"] span.katex-mathml > math')).toHaveCount(1)
      await expect(math.locator('[data-math-display="block"] span.katex-mathml > math')).toHaveCount(1)
      await expect(math.locator('[data-math-display="inline"] annotation')).toHaveText('E = mc^2')
      await expect(math.locator('[data-math-display="block"] annotation')).toHaveText(
        '\\int_0^1 x^2\\,dx = \\frac{1}{3}',
      )
      const mathResults = await scanMarkdown(page)
      expect(mathResults.violations, 'ready math violations').toEqual([])
    } finally {
      await math.unmount()
    }

    const alerts = await mount(TrMarkdownStory, {
      props: { content: alertsContent, features: { alerts: { enabled: true } } },
    })
    try {
      await expect(alerts.getByRole('note')).toHaveCount(1)
      await expect(alerts.getByRole('alert')).toHaveCount(1)
      const alertResults = await scanMarkdown(page)
      expect(alertResults.violations, 'alert role violations').toEqual([])
    } finally {
      await alerts.unmount()
    }
  })

  test('keeps Mermaid and math error states named and scannable', async ({ mount, page }) => {
    const mermaid = await mount(TrMarkdownStory, {
      props: {
        content: mermaidErrorContent,
        features: { mermaid: { defaultMode: 'preview', enabled: true } },
      },
    })
    try {
      const mermaidBlock = mermaid.locator('[data-code-type="mermaid"]')
      await expect(mermaidBlock).toHaveAttribute('data-mermaid-state', 'error', { timeout: 30000 })
      await expect(mermaidBlock.getByRole('button', { name: 'Retry' })).toBeVisible()
      const mermaidResults = await scanMarkdown(page)
      expect(mermaidResults.violations, 'Mermaid error violations').toEqual([])
    } finally {
      await mermaid.unmount()
    }

    const math = await mount(TrMarkdownStory, {
      props: {
        content: mathErrorContent,
        features: { math: { enabled: true } },
      },
    })
    try {
      const mathBlock = math.locator('[data-code-type="math"]')
      await expect(mathBlock).toHaveAttribute('data-math-state', 'error', { timeout: 20000 })
      const mathResults = await scanMarkdown(page)
      expect(mathResults.violations, 'math error violations').toEqual([])
    } finally {
      await math.unmount()
    }
  })
})
