import { expect, test } from '@playwright/experimental-ct-vue'
import TrMarkdownPhase0Story from './TrMarkdownPhase0.story.vue'
import TrMarkdownStory from './TrMarkdown.story.vue'

const fence = (source: string) => `\`\`\`mermaid\n${source}\n\`\`\``

const flowchart = `flowchart TD
  A[Input] --> B[Output]`

const sequence = `sequenceDiagram
  participant User
  participant Robot
  User->>Robot: Render Markdown
  Robot-->>User: Safe SVG`

const architecture = `architecture-beta
  group app(cloud)[App]
  service browser(server)[Browser] in app
  service api(server)[API] in app
  browser:R -- L:api`

const architecturePrototypePollution = `architecture-beta
  group mermaidPrototypePollutionMarker(cloud)[Marker]
  service a(server)[A] in __proto__
  service b(server)[B] in mermaidPrototypePollutionMarker
  a:R -- L:b`

const xychart = `xychart-beta
  x-axis [Jan, Feb, Mar]
  y-axis "Requests" 0 --> 10
  line [2, 4, 7]`

const radar = `radar-beta
  axis latency, errors, coverage
  curve service { 2, 1, 3 }
  ticks 3`

test.describe('TrMarkdown Mermaid security and compatibility gates', () => {
  test('keeps Mermaid disabled by default and renders flowchart and sequence when enabled', async ({ mount }) => {
    const disabled = await mount(TrMarkdownStory, { props: { content: fence(flowchart) } })
    await expect(disabled.locator('[data-code-type="mermaid"]')).toHaveCount(0)
    await expect(disabled.locator('.tr-markdown__code-block-wrap')).toContainText('flowchart TD')

    const component = await mount(TrMarkdownStory, {
      props: {
        content: `${fence(flowchart)}\n\n${fence(sequence)}`,
        features: { mermaid: { enabled: true, defaultMode: 'preview' } },
      },
    })

    const diagrams = component.locator('[data-code-type="mermaid"]')
    await expect(diagrams).toHaveCount(2)
    await expect(diagrams.nth(0)).toHaveAttribute('data-mermaid-state', 'ready', { timeout: 30000 })
    await expect(diagrams.nth(1)).toHaveAttribute('data-mermaid-state', 'ready', { timeout: 30000 })
    await expect(diagrams.nth(0).locator('.tr-markdown__mermaid-svg > svg')).toHaveCount(1)
    await expect(diagrams.nth(1).locator('.tr-markdown__mermaid-svg > svg')).toHaveCount(1)
  })

  test('renders the supported architecture diagram without mutating Object.prototype', async ({ mount, page }) => {
    const component = await mount(TrMarkdownStory, {
      props: {
        content: fence(architecture),
        features: { mermaid: { enabled: true } },
      },
    })

    const diagram = component.locator('[data-code-type="mermaid"]')
    await expect(diagram).toHaveAttribute('data-mermaid-state', 'ready', { timeout: 30000 })
    await expect(diagram.locator('.tr-markdown__mermaid-svg > svg')).toHaveCount(1)
    await expect
      .poll(() =>
        page.evaluate(() => ({
          horizontal: ({} as { horizontal?: unknown }).horizontal,
          vertical: ({} as { vertical?: unknown }).vertical,
        })),
      )
      .toEqual({ horizontal: undefined, vertical: undefined })
  })

  // These small fixtures verify supported syntax and bounded rendering only.
  // They are not a DoS proof; unbounded advisory payloads must stay out of the
  // main test process and require a separately budgeted browser job.
  test('renders supported XY chart and radar syntax with bounded fixtures', async ({ mount }) => {
    const component = await mount(TrMarkdownStory, {
      props: {
        content: `${fence(xychart)}\n\n${fence(radar)}`,
        features: { mermaid: { enabled: true } },
      },
    })

    const diagrams = component.locator('[data-code-type="mermaid"]')
    await expect(diagrams).toHaveCount(2)
    await expect(diagrams.nth(0)).toHaveAttribute('data-mermaid-state', 'ready', { timeout: 30000 })
    await expect(diagrams.nth(1)).toHaveAttribute('data-mermaid-state', 'ready', { timeout: 30000 })
  })

  test('does not apply Mermaid themeCSS to a sibling outside the SVG', async ({ mount }) => {
    const cssInjection = `%%{init: {"themeCSS": "& + * { background: rgb(1, 2, 3) !important; }"}}%%
flowchart TD
  A --> B`
    const component = await mount(TrMarkdownStory, {
      props: {
        content: fence(cssInjection),
        features: { mermaid: { enabled: true } },
      },
    })

    const diagram = component.locator('[data-code-type="mermaid"]')
    await expect(diagram).toHaveAttribute('data-mermaid-state', 'ready', { timeout: 30000 })
    const siblingBackground = await diagram.locator('.tr-markdown__mermaid-svg > svg').evaluate((svg) => {
      const sibling = document.createElement('span')
      sibling.dataset.mermaidSiblingProbe = 'true'
      svg.parentElement?.appendChild(sibling)
      return getComputedStyle(sibling).backgroundColor
    })
    expect(siblingBackground).not.toBe('rgb(1, 2, 3)')
  })

  test('does not let the architecture prototype pollution payload modify Object.prototype', async ({ mount, page }) => {
    await page.evaluate(() => {
      delete (Object.prototype as { horizontal?: unknown }).horizontal
      delete (Object.prototype as { vertical?: unknown }).vertical
    })

    const component = await mount(TrMarkdownStory, {
      props: {
        content: fence(architecturePrototypePollution),
        features: { mermaid: { enabled: true } },
      },
    })

    const diagram = component.locator('[data-code-type="mermaid"]')
    await expect(diagram).toHaveAttribute('data-mermaid-state', /^(ready|error)$/, { timeout: 30000 })
    if ((await diagram.getAttribute('data-mermaid-state')) === 'error') {
      await expect(diagram.locator('.tr-markdown__mermaid-source').last()).toContainText('architecture-beta')
    }
    await expect
      .poll(() =>
        page.evaluate(() => ({
          hasHorizontal: Object.prototype.hasOwnProperty.call(Object.prototype, 'horizontal'),
          hasVertical: Object.prototype.hasOwnProperty.call(Object.prototype, 'vertical'),
          horizontal: ({} as { horizontal?: unknown }).horizontal,
          vertical: ({} as { vertical?: unknown }).vertical,
        })),
      )
      .toEqual({ hasHorizontal: false, hasVertical: false, horizontal: undefined, vertical: undefined })
  })

  test('keeps source fallback and theme rendering available in light and dark surfaces', async ({ mount }) => {
    for (const theme of ['light', 'dark'] as const) {
      const component = await mount(TrMarkdownPhase0Story, {
        props: {
          content: fence(flowchart),
          features: { mermaid: { enabled: true, defaultMode: 'preview' } },
          mode: 'standalone',
          theme,
        },
      })
      const diagram = component.locator('[data-code-type="mermaid"]')
      await expect(diagram).toHaveAttribute('data-mermaid-state', 'ready', { timeout: 30000 })
      await expect(diagram).toHaveAttribute('data-mermaid-theme', theme === 'dark' ? 'dark' : 'default')
      await diagram.getByRole('button', { name: 'Code', exact: true }).press('Enter')
      await expect(diagram.locator('.tr-markdown__mermaid-source')).toContainText('flowchart TD')
      await component.unmount()
    }
  })
})
