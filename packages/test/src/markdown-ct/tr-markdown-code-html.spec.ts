import { expect, test } from '@playwright/experimental-ct-vue'
import CodeFenceResolver from '../../../components/src/markdown/components/code-block/CodeFenceResolver.vue'
import TrMarkdownStory from './TrMarkdown.story.vue'

const snippetContent = `\`\`\`bash
pnpm install
\`\`\``

const fullCodeContent = `\`\`\`ts
export function greetUser(name: string) {
  console.log('hewwo ' + name) // [!code --]
  console.log('Hello ' + name) // [!code ++]
  return \`Welcome, \${name}!\`
}
\`\`\``

const notationBoundaryContent = `\`\`\`ts
const highlighted = true // [!code highlight]
const focused = true // [!code focus]
const rangedStart = true // [!code ++:2]
const rangedEnd = true
const removed = true // [!code --]
\`\`\``

const literalNotationContent = `\`\`\`ts
{
  const literal = '// [!code ++]'
}
\`\`\``

const disabledTransformerContent = `\`\`\`ts
const literal = '// [!code ++]'
const source = true // [!code --]
\`\`\``

const htmlPreviewDocument = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>TinyRobot HTML Preview Test</title>
  </head>
  <body>
    <main>
      <h1>Hello from inside Markdown</h1>
      <p>This block is rendered by HtmlPreview.</p>
    </main>
  </body>
</html>`

const htmlPreviewFragment = `<section>
  <h1>Fragment fallback</h1>
  <p>This stays as code because it is not a full HTML document.</p>
</section>`

const createHtmlFence = (source: string) => `\`\`\`html
${source}
\`\`\``

const createStreamingHtmlFence = (source: string) => `\`\`\`html
${source}
\`\`\``

const createClosedStreamingHtmlFenceWithoutTrailingNewline = (source: string) => `\`\`\`html
${source}
\`\`\``

const keyboardScrollableCodeContent = `\`\`\`ts
const fencedCode = 'This deliberately long line must scroll horizontally in a narrow markdown surface.'
\`\`\`

    const indentedCode = 'This deliberately long line must scroll horizontally in a narrow markdown surface.'`

const streamingHeadOnly = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Streaming HTML`

const streamingHeadClosed = `${streamingHeadOnly}</title>
  </head>
  <body>
    <main>Live preview can boot without script.</main>`

const streamingScriptLocked = `${streamingHeadOnly}</title>
  </head>
  <body>
    <script>window.__tinyRobotPreview = true</script>`

const streamingClosedDocument = `${streamingScriptLocked}
  </body>
</html>`

test.describe('TrMarkdown code and HTML preview contracts', () => {
  test('keeps the default preview opaque and blocks canary resource requests', async ({ mount, page }) => {
    const canaryRequests: Array<{ resourceType: string; url: string }> = []
    await page.route('**/*', async (route) => {
      const request = route.request()
      if (request.url().includes('/canary/')) {
        canaryRequests.push({ resourceType: request.resourceType(), url: request.url() })
        await route.abort()
        return
      }

      await route.continue()
    })

    const isolationDocument = `<!doctype html>
<html><head><title>isolated</title></head>
<body>
  <main style="height: 480px">Inline preview content</main>
  <img src="https://preview-canary.invalid/canary/image.png"><audio src="https://preview-canary.invalid/canary/audio.mp3"></audio>
  <video src="https://preview-canary.invalid/canary/video.mp4"></video>
  <link rel="stylesheet" href="https://preview-canary.invalid/canary/style.css">
  <script src="https://preview-canary.invalid/canary/external.js"></script>
  <form action="https://preview-canary.invalid/canary/form" method="post"><button type="submit">submit</button></form>
  <script>
    document.body.dataset.inlineScript = 'worked';
    try { parent.document.body.dataset.hostAccess = 'worked'; } catch (_) { document.body.dataset.parentAccess = 'blocked'; }
    try { top.location.href = 'https://example.invalid/top'; } catch (_) { document.body.dataset.topNavigation = 'blocked'; }
    try { document.body.dataset.popup = window.open('/canary/popup') ? 'worked' : 'blocked'; } catch (_) { document.body.dataset.popup = 'blocked'; }
    fetch('https://preview-canary.invalid/canary/fetch').catch(() => { document.body.dataset.fetch = 'blocked'; });
  </script>
</body></html>`

    const component = await mount(TrMarkdownStory, {
      props: {
        content: createHtmlFence(isolationDocument),
        features: { htmlPreview: { defaultHeight: 120, enabled: true } },
      },
    })

    const previewBlock = component.locator('[data-code-type="html-preview"]').first()
    const iframe = previewBlock.locator('iframe.tr-markdown__html-preview-iframe')
    await expect(iframe).toHaveAttribute('sandbox', 'allow-scripts')
    const frame = await iframe.contentFrame()
    expect(frame).not.toBeNull()
    await expect(frame!.locator('body')).toHaveAttribute('data-inline-script', 'worked')
    await expect(frame!.locator('body')).toHaveAttribute('data-parent-access', 'blocked')
    await expect(frame!.locator('body')).toHaveAttribute('data-top-navigation', 'blocked')
    await expect(frame!.locator('body')).toHaveAttribute('data-popup', 'blocked')
    await expect(frame!.locator('body')).toHaveAttribute('data-fetch', 'blocked')
    await frame!.getByRole('button', { name: 'submit' }).click()
    await expect.poll(() => canaryRequests).toEqual([])
    await expect(page.locator('body')).not.toHaveAttribute('data-host-access', 'worked')
    await expect(iframe).toHaveCSS('height', /^(?!120px$)/)
  })

  test('blocks resources that appear before a fake head in malformed source', async ({ mount, page }) => {
    const canaryRequests: string[] = []
    await page.route('**/*', async (route) => {
      if (route.request().url().includes('/canary/')) {
        canaryRequests.push(route.request().url())
        await route.abort()
        return
      }

      await route.continue()
    })
    const malformedDocument = `<script src="https://preview-canary.invalid/canary/leading.js"></script>
<img src="https://preview-canary.invalid/canary/leading.png"><!-- <head> --><html><body><main>malformed</main></body></html>`
    const component = await mount(TrMarkdownStory, {
      props: {
        content: createHtmlFence(malformedDocument),
        features: { htmlPreview: { enabled: true } },
      },
    })

    const iframe = component.locator('iframe.tr-markdown__html-preview-iframe')
    await expect(iframe).toHaveCount(1)
    await expect.poll(() => canaryRequests).toEqual([])
  })

  test('keeps an explicit empty sandbox empty and prevents inline script execution', async ({ mount }) => {
    const scriptDocument = `<!doctype html><html><body><script>document.body.dataset.executed = 'true'</script><main>script boundary</main></body></html>`
    const component = await mount(TrMarkdownStory, {
      props: {
        content: createHtmlFence(scriptDocument),
        features: { htmlPreview: { enabled: true, sandbox: '' } },
      },
    })

    const iframe = component.locator('iframe.tr-markdown__html-preview-iframe')
    await expect(iframe).toHaveAttribute('sandbox', '')
    const frame = await iframe.contentFrame()
    expect(frame).not.toBeNull()
    await expect(frame!.locator('body')).not.toHaveAttribute('data-executed', 'true')
  })

  test('exposes the sandbox navigation boundary for meta refresh', async ({ mount, page }) => {
    const navigationRequests: string[] = []
    await page.route('**/*', async (route) => {
      if (route.request().url().includes('/canary/navigation')) {
        navigationRequests.push(route.request().url())
        await route.abort()
        return
      }

      await route.continue()
    })
    const navigationDocument = `<!doctype html><html><head><meta http-equiv="refresh" content="0;url=https://preview-canary.invalid/canary/navigation"></head><body><main>navigation boundary</main></body></html>`
    const component = await mount(TrMarkdownStory, {
      props: {
        content: createHtmlFence(navigationDocument),
        features: { htmlPreview: { enabled: true } },
      },
    })

    const iframe = component.locator('iframe.tr-markdown__html-preview-iframe')
    await expect(iframe).toHaveCount(1)
    await expect.poll(() => navigationRequests.length).toBe(1)
  })

  test('rejects cross-instance height messages while retaining valid auto-height', async ({ mount, page }) => {
    const documentWithHeight = (label: string, forgedMessage = '') =>
      `<!doctype html><html><body><main style="height: 220px">${label}</main>${forgedMessage}</body></html>`
    await page.evaluate(() => {
      const messages = ((window as Window & { __htmlPreviewMessages?: unknown[] }).__htmlPreviewMessages ||= [])
      window.addEventListener('message', (event) => {
        if (event.data?.type === 'tr-markdown-html-preview:auto-height') messages.push(event.data)
      })
    })
    const component = await mount(TrMarkdownStory, {
      props: {
        content: `${createHtmlFence(documentWithHeight('one'))}\n\n${createHtmlFence(documentWithHeight('two'))}`,
        features: { htmlPreview: { defaultHeight: 120, enabled: true } },
      },
    })

    const iframes = component.locator('iframe.tr-markdown__html-preview-iframe')
    await expect(iframes).toHaveCount(2)
    await expect(iframes.nth(0)).toHaveCSS('height', /^(?!120px$)/)
    await expect(iframes.nth(1)).toHaveCSS('height', /^(?!120px$)/)
    const targetHeight = await iframes.nth(1).evaluate((iframe) => getComputedStyle(iframe).height)
    const secondSrcDoc = await iframes.nth(1).getAttribute('srcdoc')
    const secondFrameId = secondSrcDoc?.match(/const frameId = "([^"]+)"/)?.[1]
    expect(secondFrameId).toBeTruthy()

    const firstFrame = await iframes.nth(0).contentFrame()
    expect(firstFrame).not.toBeNull()
    await firstFrame!.locator('body').evaluate((_, frameId) => {
      window.parent.postMessage({ frameId, height: 777, type: 'tr-markdown-html-preview:auto-height' }, '*')
    }, secondFrameId)
    await expect
      .poll(() =>
        page.evaluate(
          (frameId) =>
            (
              (window as Window & { __htmlPreviewMessages?: Array<{ frameId?: string; height?: number }> })
                .__htmlPreviewMessages || []
            ).some((message) => message.frameId === frameId && message.height === 777),
          secondFrameId,
        ),
      )
      .toBe(true)
    await expect.poll(() => iframes.nth(1).evaluate((iframe) => getComputedStyle(iframe).height)).toBe(targetHeight)
  })

  test('bounds configured and content-reported preview heights', async ({ mount }) => {
    const heightDocument = `<!doctype html><html><body><main>height</main></body></html>`
    const cases = [
      { defaultHeight: -20, expected: '120px' },
      { defaultHeight: Number.NaN, expected: '400px' },
      { defaultHeight: 99999, expected: '1200px' },
    ]

    for (const { defaultHeight, expected } of cases) {
      const component = await mount(TrMarkdownStory, {
        props: {
          content: createHtmlFence(heightDocument),
          features: { htmlPreview: { defaultHeight, enabled: true } },
        },
      })

      const iframe = component.locator('iframe.tr-markdown__html-preview-iframe')
      await expect.poll(() => iframe.evaluate((node) => getComputedStyle(node).height)).toBe(expected)
      await component.unmount()
    }

    const hugeContent = `<!doctype html><html><body><main style="height: 5000px">height</main></body></html>`
    const huge = await mount(TrMarkdownStory, {
      props: {
        content: createHtmlFence(hugeContent),
        features: { htmlPreview: { defaultHeight: 120, enabled: true } },
      },
    })
    const hugeIframe = huge.locator('iframe.tr-markdown__html-preview-iframe')
    await expect.poll(() => hugeIframe.evaluate((node) => getComputedStyle(node).height)).toBe('1200px')
    await huge.unmount()
  })

  test('shows snippet copy interaction and copied feedback', async ({ mount }) => {
    const component = await mount(TrMarkdownStory, {
      props: {
        code: {
          highlight: {
            engine: 'shiki',
          },
        },
        content: snippetContent,
      },
    })

    const snippet = component.locator('.tr-markdown__code-snippet-wrap').first()
    const copyButton = snippet.locator('.tr-markdown__copy-button').first()

    await expect(snippet).toBeVisible()
    await snippet.locator('.shiki').waitFor({ state: 'visible', timeout: 15000 })
    await expect(copyButton).toBeVisible()
    await copyButton.click()
    await expect(copyButton).toHaveAttribute('title', 'Copied')
  })

  test('renders full code mode, transformer output, expand state, and custom actions', async ({ mount }) => {
    const component = await mount(TrMarkdownStory, {
      props: {
        code: {
          blockMode: 'full',
          highlight: {
            enableTransformer: true,
            engine: 'shiki',
          },
        },
        content: fullCodeContent,
        fixture: 'code-actions',
      },
    })

    const block = component.locator('.tr-markdown__code-block-wrap--full').first()
    const expandButton = block.locator('.tr-markdown__code-expand').first()

    await expect(block).toHaveAttribute('data-language', 'ts')
    await block.locator('.shiki').waitFor({ state: 'visible', timeout: 15000 })
    await expect(block.locator('.shiki .line.diff.add')).toHaveCount(1)
    await expect(block.locator('.shiki .line.diff.remove')).toHaveCount(1)
    await expect(block.locator('.shiki')).not.toContainText('[!code')
    await expect(block.locator('.tr-markdown__code-language')).toContainText('TypeScript')
    await expect(block.getByRole('button', { name: 'Custom action' })).toBeVisible()
    await expect(block.locator('.markdown-ct__custom-code-action')).toHaveAttribute('data-code-action-language', 'ts')
    await expect(expandButton).toHaveAttribute('title', 'Collapse code block')

    await expandButton.click()

    await expect(expandButton).toHaveAttribute('title', 'Expand code block')
    await expect(block.locator('.tr-markdown__code-full-body')).toHaveClass(/tr-markdown__code-full-body--collapsed/)
  })

  test('keeps notation semantics and records the explicit opt-in string limitation', async ({ mount, page }) => {
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (value: string) => {
            ;(window as Window & { __r7Copied?: string }).__r7Copied = value
          },
        },
      })
    })
    const component = await mount(TrMarkdownStory, {
      props: {
        code: {
          blockMode: 'full',
          highlight: { enableTransformer: true, engine: 'shiki' },
        },
        content: notationBoundaryContent,
      },
    })

    const block = component.locator('.tr-markdown__code-block-wrap--full').first()
    const lines = block.locator('.shiki .line')
    await expect(block.locator('.shiki')).toBeVisible({ timeout: 15000 })
    await expect(lines.nth(0)).toHaveClass(/highlighted/)
    await expect(lines.nth(1)).toHaveClass(/focused/)
    await expect(lines.nth(2)).toHaveClass(/diff add/)
    await expect(lines.nth(3)).toHaveClass(/diff add/)
    await expect(lines.nth(4)).toHaveClass(/diff remove/)
    await expect(block.locator('.shiki')).not.toContainText('[!code highlight]')
    await expect(block.locator('.shiki')).not.toContainText('[!code focus]')

    // Shiki's official notation matcher treats comment-like text inside a
    // string as notation when transformers are explicitly enabled. The
    // default and disabled-transformer paths below retain source exactly.
    const literal = await mount(TrMarkdownStory, {
      props: {
        code: { blockMode: 'full', highlight: { enableTransformer: true, engine: 'shiki' } },
        content: literalNotationContent,
      },
    })
    const literalBlock = literal.locator('.tr-markdown__code-block-wrap--full').first()
    await expect(literalBlock.locator('.shiki')).toBeVisible({ timeout: 15000 })
    await expect(literalBlock.locator('.shiki .line.diff.add')).toHaveCount(1)
    await expect(literalBlock.locator('.shiki')).not.toContainText('[!code')
    await literalBlock.getByRole('button', { name: 'Copy code' }).click()
    await expect
      .poll(() => page.evaluate(() => (window as Window & { __r7Copied?: string }).__r7Copied))
      .toContain("const literal = '// [!code ++]'")
  })

  test('keeps exact source when Shiki transformers are disabled', async ({ mount }) => {
    const component = await mount(TrMarkdownStory, {
      props: {
        code: {
          blockMode: 'full',
          highlight: { enableTransformer: false, engine: 'shiki' },
        },
        content: disabledTransformerContent,
      },
    })

    const block = component.locator('.tr-markdown__code-block-wrap--full').first()
    await expect(block.locator('.shiki')).toBeVisible({ timeout: 15000 })
    await expect(block.locator('.shiki')).toContainText("const literal = '// [!code ++]'")
    await expect(block.locator('.shiki')).toContainText('const source = true // [!code --]')
    await expect(block.locator('.shiki .line.diff')).toHaveCount(0)
  })

  test.describe('keyboard scrolling for multiline code blocks', () => {
    test.use({ viewport: { width: 375, height: 900 } })

    test('reaches fenced and indented scroll regions from the keyboard', async ({ mount, page }) => {
      const component = await mount(TrMarkdownStory, {
        props: {
          code: {
            copyable: false,
            showLanguage: false,
          },
          content: keyboardScrollableCodeContent,
          variant: 'bubble',
        },
      })

      const regions = component.locator('.tr-markdown__code-block')
      await expect(regions).toHaveCount(2)
      await expect(regions.nth(0).locator('.hljs-keyword').first()).toBeVisible()
      await expect(regions.nth(1).locator('.tr-markdown__code-plain')).toBeVisible()

      await page.evaluate(() => {
        const sentinel = document.createElement('button')
        sentinel.type = 'button'
        sentinel.textContent = 'Before code blocks'
        sentinel.id = 'markdown-ct-code-keyboard-sentinel'
        document.body.prepend(sentinel)
        sentinel.focus()
      })

      for (const region of await regions.all()) {
        await page.keyboard.press('Tab')
        await expect(region).toBeFocused()
        await expect(region).toHaveAttribute('role', 'region')
        await expect(region).toHaveAttribute('aria-label', 'Code block')
        await expect(region).toHaveAttribute('tabindex', '0')
        await expect(region).toHaveCSS('overflow-x', 'auto')
        expect(await region.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
        await expect(region).toHaveCSS('outline-style', 'solid')

        await page.keyboard.press('ArrowRight')
        await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
      }
    })

    test('removes the collapsed full body from the focus tree', async ({ mount }) => {
      const component = await mount(TrMarkdownStory, {
        props: {
          code: {
            blockMode: 'full',
            defaultExpand: false,
            highlight: { enabled: false },
          },
          content: keyboardScrollableCodeContent,
        },
      })

      const block = component.locator('.tr-markdown__code-block-wrap--full').first()
      const body = block.locator('.tr-markdown__code-full-body')
      const region = block.locator('.tr-markdown__code-block')
      const expandButton = block.locator('.tr-markdown__code-expand')

      await expect(body).toHaveAttribute('inert', '')
      await expect(region).toHaveAttribute('tabindex', '0')
      await region.focus()
      await expect(region).not.toBeFocused()

      await expandButton.click()
      await expect(body).not.toHaveAttribute('inert', '')
      await expect(region).toHaveAttribute('tabindex', '0')
      await region.focus()
      await expect(region).toBeFocused()
    })
  })

  test('renders HTML preview only when enabled and falls back for fragments', async ({ mount }) => {
    const disabled = await mount(TrMarkdownStory, {
      props: {
        content: createHtmlFence(htmlPreviewDocument),
      },
    })

    await expect(disabled.locator('[data-code-type="html-preview"]')).toHaveCount(0)
    await expect(disabled.locator('.tr-markdown__code-block-wrap')).toHaveCount(1)

    const enabled = await mount(TrMarkdownStory, {
      props: {
        content: createHtmlFence(htmlPreviewDocument),
        features: {
          htmlPreview: {
            defaultHeight: 260,
            enabled: true,
            fileName: 'tiny-robot-html-preview.html',
          },
        },
      },
    })

    const previewBlock = enabled.locator('[data-code-type="html-preview"]').first()
    const previewButton = previewBlock.getByRole('button', { name: 'Preview', exact: true })

    await expect(previewBlock).toHaveCount(1)
    await expect(previewBlock.locator('iframe.tr-markdown__html-preview-iframe')).toHaveCount(1)
    await expect(previewBlock.locator('iframe.tr-markdown__html-preview-iframe')).toHaveAttribute(
      'sandbox',
      'allow-scripts',
    )
    await expect(previewButton).toHaveClass(/tr-markdown__html-preview-segment--active/)

    const sourceEnabled = await mount(TrMarkdownStory, {
      props: {
        content: createHtmlFence(htmlPreviewDocument),
        features: {
          htmlPreview: {
            defaultMode: 'source',
            enabled: true,
          },
        },
      },
    })
    const sourceBlock = sourceEnabled.locator('[data-code-type="html-preview"]').first()

    await expect(sourceBlock.getByRole('button', { name: 'Code', exact: true })).toHaveClass(
      /tr-markdown__html-preview-segment--active/,
    )
    await expect(sourceBlock.locator('.tr-markdown__html-preview-source')).toContainText('Hello from inside Markdown')
    await expect(sourceBlock.getByRole('button', { name: 'Copy HTML code' })).toBeVisible()
    await expect(sourceBlock.getByRole('button', { name: 'Download HTML' })).toBeVisible()

    const fragment = await mount(TrMarkdownStory, {
      props: {
        content: createHtmlFence(htmlPreviewFragment),
        features: {
          htmlPreview: {
            enabled: true,
          },
        },
      },
    })

    await expect(fragment.locator('[data-code-type="html-preview"]')).toHaveCount(0)
    await expect(fragment.locator('.tr-markdown__code-block-wrap')).toHaveCount(1)
  })

  test('preserves the HTML source passed into the code fence resolver', async ({ mount }) => {
    const component = await mount(CodeFenceResolver, {
      props: {
        code: `${htmlPreviewDocument}\n`,
        highlight: false,
        htmlPreview: {
          defaultMode: 'source',
          enabled: true,
        },
        language: 'html',
      },
    })

    const sourceText = await component.locator('.tr-markdown__html-preview-source code').textContent()

    expect(sourceText?.startsWith('<!doctype html>')).toBe(true)
    expect(sourceText?.endsWith('</html>\n')).toBe(true)
    expect(sourceText?.endsWith('</html>')).toBe(false)
  })

  test('matches HTML preview streaming auto live and defer behavior', async ({ mount }) => {
    const autoNoScript = await mount(TrMarkdownStory, {
      props: {
        content: createStreamingHtmlFence(streamingHeadOnly),
        features: {
          htmlPreview: {
            enabled: true,
            streamingMode: 'auto',
          },
        },
        streaming: {
          active: true,
          enabled: true,
        },
      },
    })
    const autoNoScriptBlock = autoNoScript.locator('[data-code-type="html-preview"]').first()

    await expect(autoNoScriptBlock).toHaveAttribute('data-html-preview-streaming-mode', 'auto')
    await expect(autoNoScriptBlock).toHaveAttribute('data-html-preview-pending', 'true')
    await expect(autoNoScriptBlock).toHaveAttribute('data-html-preview-pending-reason', 'head')
    await expect(autoNoScriptBlock.locator('iframe.tr-markdown__html-preview-iframe')).toHaveCount(0)

    await autoNoScript.update({
      props: {
        content: createStreamingHtmlFence(streamingHeadClosed),
        features: {
          htmlPreview: {
            enabled: true,
            streamingMode: 'auto',
          },
        },
        streaming: {
          active: true,
          enabled: true,
        },
      },
    })

    await expect(autoNoScriptBlock).toHaveAttribute('data-html-preview-head-closed', 'true')
    await expect(autoNoScriptBlock).toHaveAttribute('data-html-preview-pending', 'false')
    await expect(autoNoScriptBlock).toHaveAttribute('data-html-preview-live-committed', 'true')
    await expect(autoNoScriptBlock.locator('iframe.tr-markdown__html-preview-iframe')).toHaveCount(1)

    const autoScript = await mount(TrMarkdownStory, {
      props: {
        content: createStreamingHtmlFence(streamingScriptLocked),
        features: {
          htmlPreview: {
            enabled: true,
            streamingMode: 'auto',
          },
        },
        streaming: {
          active: true,
          enabled: true,
        },
      },
    })
    const autoScriptBlock = autoScript.locator('[data-code-type="html-preview"]').first()

    await expect(autoScriptBlock).toHaveAttribute('data-html-preview-script-locked', 'true')
    await expect(autoScriptBlock).toHaveAttribute('data-html-preview-pending', 'true')
    await expect(autoScriptBlock).toHaveAttribute('data-html-preview-pending-reason', 'script')
    await expect(autoScriptBlock.locator('iframe.tr-markdown__html-preview-iframe')).toHaveCount(0)

    await autoScript.update({
      props: {
        content: createStreamingHtmlFence(streamingClosedDocument),
        features: {
          htmlPreview: {
            enabled: true,
            streamingMode: 'auto',
          },
        },
        streaming: {
          active: true,
          enabled: true,
        },
      },
    })

    await expect(autoScriptBlock).toHaveAttribute('data-html-preview-pending', 'false')
    await expect(autoScriptBlock).toHaveAttribute('data-html-preview-stable', 'true')
    await expect(autoScriptBlock.locator('iframe.tr-markdown__html-preview-iframe')).toHaveCount(1)

    const liveScript = await mount(TrMarkdownStory, {
      props: {
        content: createStreamingHtmlFence(streamingScriptLocked),
        features: {
          htmlPreview: {
            enabled: true,
            streamingMode: 'live',
          },
        },
        streaming: {
          active: true,
          enabled: true,
        },
      },
    })
    const liveScriptBlock = liveScript.locator('[data-code-type="html-preview"]').first()

    await expect(liveScriptBlock).toHaveAttribute('data-html-preview-streaming-mode', 'live')
    await expect(liveScriptBlock).toHaveAttribute('data-html-preview-script-locked', 'true')
    await expect(liveScriptBlock).toHaveAttribute('data-html-preview-pending', 'false')
    await expect(liveScriptBlock).toHaveAttribute('data-html-preview-live-committed', 'true')
    await expect(liveScriptBlock.locator('iframe.tr-markdown__html-preview-iframe')).toHaveCount(1)

    const deferNoScript = await mount(TrMarkdownStory, {
      props: {
        content: createStreamingHtmlFence(streamingHeadClosed),
        features: {
          htmlPreview: {
            enabled: true,
            streamingMode: 'defer',
          },
        },
        streaming: {
          active: true,
          enabled: true,
        },
      },
    })
    const deferNoScriptBlock = deferNoScript.locator('[data-code-type="html-preview"]').first()

    await expect(deferNoScriptBlock).toHaveAttribute('data-html-preview-streaming-mode', 'defer')
    await expect(deferNoScriptBlock).toHaveAttribute('data-html-preview-head-closed', 'true')
    await expect(deferNoScriptBlock).toHaveAttribute('data-html-preview-pending', 'true')
    await expect(deferNoScriptBlock).toHaveAttribute('data-html-preview-pending-reason', 'defer')
    await expect(deferNoScriptBlock.locator('iframe.tr-markdown__html-preview-iframe')).toHaveCount(0)
  })

  test('keeps a closed trailing HTML fence in the stable parser path while streaming', async ({ mount }) => {
    const component = await mount(TrMarkdownStory, {
      props: {
        content: createClosedStreamingHtmlFenceWithoutTrailingNewline(htmlPreviewDocument),
        features: {
          htmlPreview: {
            enabled: true,
            streamingMode: 'auto',
          },
        },
        streaming: {
          active: true,
          enabled: true,
          smoothingChars: 32,
        },
      },
    })

    const previewBlock = component.locator('[data-code-type="html-preview"]').first()

    await expect(previewBlock).toHaveCount(1)
    await expect(previewBlock).toHaveAttribute('data-html-preview-pending', 'false')
    await expect(previewBlock.locator('iframe.tr-markdown__html-preview-iframe')).toHaveCount(1)
    await expect(component.locator('.tr-markdown__stream-tail')).toHaveCount(0)
  })
})
