import { describe, expect, it } from 'vitest'
import {
  DEFAULT_HTML_PREVIEW_HEIGHT,
  DEFAULT_HTML_PREVIEW_SANDBOX,
  HTML_PREVIEW_AUTO_HEIGHT_MESSAGE_TYPE,
} from './const'
import {
  buildStaticSrcDoc,
  containsScript,
  isFullHtmlDocument,
  isHtmlContentClosed,
  parseHtmlFenceTail,
  resolveHtmlPreviewConfig,
} from './utils'

describe('resolveHtmlPreviewConfig', () => {
  it('uses disabled defaults for absent and false config', () => {
    const expected = {
      defaultHeight: DEFAULT_HTML_PREVIEW_HEIGHT,
      defaultMode: 'preview',
      downloadable: true,
      enabled: false,
      fileName: 'preview.html',
      sandbox: DEFAULT_HTML_PREVIEW_SANDBOX,
      streamingMode: 'auto',
    }
    expect(resolveHtmlPreviewConfig()).toEqual(expected)
    expect(resolveHtmlPreviewConfig(false)).toEqual(expected)
  })

  it('resolves boolean and object config with explicit values taking precedence', () => {
    expect(resolveHtmlPreviewConfig(true)).toMatchObject({ enabled: true, streamingMode: 'auto' })
    expect(
      resolveHtmlPreviewConfig({
        copyable: false,
        defaultHeight: 260,
        defaultMode: 'source',
        downloadable: false,
        enabled: false,
        fileName: 'custom.html',
        sandbox: 'allow-scripts',
        streamingMode: 'defer',
      }),
    ).toEqual({
      copyable: false,
      defaultHeight: 260,
      defaultMode: 'source',
      downloadable: false,
      enabled: false,
      fileName: 'custom.html',
      sandbox: 'allow-scripts',
      streamingMode: 'defer',
    })
    expect(resolveHtmlPreviewConfig({ streamingMode: 'live' })).toMatchObject({ enabled: true, streamingMode: 'live' })
  })

  it('passes explicit height boundaries through without an implicit clamp', () => {
    expect(resolveHtmlPreviewConfig({ defaultHeight: 0 }).defaultHeight).toBe(0)
    expect(resolveHtmlPreviewConfig({ defaultHeight: -20 }).defaultHeight).toBe(-20)
    expect(resolveHtmlPreviewConfig({ defaultHeight: Number.NaN }).defaultHeight).toBeNaN()
    expect(resolveHtmlPreviewConfig({ defaultHeight: undefined, fileName: undefined })).toMatchObject({
      defaultHeight: DEFAULT_HTML_PREVIEW_HEIGHT,
      fileName: 'preview.html',
    })
  })
})

describe('HTML preview pure helpers', () => {
  it('detects full documents, closed documents, and script content within their bounded scans', () => {
    expect(isFullHtmlDocument('')).toBe(false)
    expect(isFullHtmlDocument('<!DOCTYPE HTML><html><body /></html>')).toBe(true)
    expect(isFullHtmlDocument('<html><body /></html>')).toBe(true)
    expect(isFullHtmlDocument('plain fragment')).toBe(false)
    expect(isHtmlContentClosed('')).toBe(false)
    expect(isHtmlContentClosed('<html><body></body></HTML>')).toBe(true)
    expect(isHtmlContentClosed('<html><body>')).toBe(false)
    expect(isHtmlContentClosed('</html>' + 'x'.repeat(1025))).toBe(false)
    expect(isHtmlContentClosed(`${'x'.repeat(1024)}</html>`)).toBe(true)
    expect(isHtmlContentClosed(`${'x'.repeat(1025)}</html>`)).toBe(true)
    expect(containsScript('<SCRIPT type="module">')).toBe(true)
    expect(containsScript('<div>script</div>')).toBe(false)
    expect(containsScript('')).toBe(false)
  })

  it('parses only HTML fenced tails and preserves their exact body and marker', () => {
    expect(parseHtmlFenceTail('')).toBeUndefined()
    expect(parseHtmlFenceTail('not a fence')).toBeUndefined()
    expect(parseHtmlFenceTail('```typescript\nconst value = 1')).toBeUndefined()
    expect(parseHtmlFenceTail('```html')).toBeUndefined()
    expect(parseHtmlFenceTail('```\nplain')).toBeUndefined()
    expect(parseHtmlFenceTail('  ~~~~HTML lang\n<div>\n  body\n</div>')).toEqual({
      code: '<div>\n  body\n</div>',
      info: 'HTML lang',
      marker: '~~~~',
    })
  })

  it('injects preview helpers after an existing head or creates a document shell', () => {
    const injected = buildStaticSrcDoc({
      background: '#fff',
      content: '<head><title>x</title></head><body>x</body>',
      frameId: 'frame<1',
    })
    expect(injected).toContain('<head><meta charset="utf-8">')
    expect(injected).toContain('frame\\u003c1')
    expect(injected).toContain(HTML_PREVIEW_AUTO_HEIGHT_MESSAGE_TYPE)
    expect(injected).toContain('background: #fff')

    const htmlWithoutHead = buildStaticSrcDoc({ content: '<html><body>fragment</body></html>', frameId: 'frame-2' })
    expect(htmlWithoutHead).toContain('<html><head><meta charset="utf-8">')
    expect(htmlWithoutHead).toContain('<body>fragment</body>')

    const fragment = buildStaticSrcDoc({ content: '<p>fragment</p>', frameId: 'frame-3' })
    expect(fragment).toMatch(/^<!doctype html><html><head>/)
    expect(fragment).toContain('<body><p>fragment</p></body></html>')
  })
})
