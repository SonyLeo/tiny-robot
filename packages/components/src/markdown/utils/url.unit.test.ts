import { describe, expect, it } from 'vitest'
import { sanitizeMarkdownUrl } from './url'

describe('sanitizeMarkdownUrl', () => {
  it.each([undefined, null, 42, '', false])('rejects non-string or empty URL %j', (url) => {
    expect(sanitizeMarkdownUrl(url, 'link')).toBeUndefined()
  })

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java&#x73;cript:alert(1)',
    'java&#x3a;script:alert(1)',
    'java&colon;script:alert(1)',
    'java%73cript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,<script>alert(1)</script>',
    'data:image/svg+xml,<svg onload=alert(1)>',
    '\u0000javascript:alert(1)',
    '\njavascript:alert(1)',
    'java&#99999999;script:alert(1)',
    'java&#x110000;script:alert(1)',
    'java%3A%2F%2Funknown:alert(1)',
    'java%00script:alert(1)',
    '%ZZ:alert(1)',
    'http://[::1',
  ])('rejects dangerous link and media URL %j', (url) => {
    expect(sanitizeMarkdownUrl(url, 'link')).toBeUndefined()
    expect(sanitizeMarkdownUrl(url, 'image')).toBeUndefined()
    expect(sanitizeMarkdownUrl(url, 'media')).toBeUndefined()
  })

  it.each(['https://example.com/a', 'http://example.com/a', 'mailto:a@example.com', '/docs/a', './a', '#section'])(
    'keeps safe link URL %j',
    (url) => {
      expect(sanitizeMarkdownUrl(url, 'link')).toBe(url)
    },
  )

  it.each([
    'https://example.com/a&colon;b',
    'https://example.com/a&newline;b',
    'https://example.com/a&tab;b',
    'https://example.com/a&sol;b',
    'https://example.com/a&semi;b',
    'https://example.com/a&#58;b',
    'https://example.com/a&#x3a;b',
  ])('recognizes entity encoded URL %j', (url) => {
    expect(sanitizeMarkdownUrl(url, 'link')).toBe(url)
  })

  it.each(['https://example.com/a.png', '/images/a.png', './a.webp', 'data:image/png;base64,AAAA'])(
    'keeps safe image URL %j',
    (url) => {
      expect(sanitizeMarkdownUrl(url, 'image')).toBe(url)
    },
  )

  it('does not rewrite percent-encoded path characters', () => {
    const url = '/docs/a%20b%2Fc'
    expect(sanitizeMarkdownUrl(url, 'link')).toBe(url)
  })

  it('rejects entity values outside Unicode range without throwing', () => {
    expect(() => sanitizeMarkdownUrl('java&#999999999999999999999999;script:alert(1)', 'link')).not.toThrow()
    expect(sanitizeMarkdownUrl('java&#999999999999999999999999;script:alert(1)', 'link')).toBeUndefined()
  })

  it.each(['https://example.com/a.mp4', '/media/a.mp4', './a.webm'])('keeps safe media URL %j', (url) => {
    expect(sanitizeMarkdownUrl(url, 'media')).toBe(url)
  })
})
