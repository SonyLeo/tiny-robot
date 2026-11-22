// Inline preview code is intentional, but the document must remain an opaque,
// script-only sandbox. Resource requests are restricted by the CSP injected
// into srcdoc; self-navigation remains a known boundary of this architecture.
export const DEFAULT_HTML_PREVIEW_SANDBOX = 'allow-scripts'

export const HTML_PREVIEW_CSP = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src 'none'",
  "media-src 'none'",
  "font-src 'none'",
  "connect-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "child-src 'none'",
  "worker-src 'none'",
  "manifest-src 'none'",
].join('; ')

export const DEFAULT_HTML_PREVIEW_HEIGHT = 400

// Keep preview layout bounded even when content or application config is
// untrusted. 120px leaves room for the smallest useful preview; 1200px avoids
// an iframe message or config value consuming an unbounded page region.
export const MIN_HTML_PREVIEW_HEIGHT = 120
export const MAX_HTML_PREVIEW_HEIGHT = 1200

export const HTML_PREVIEW_SRCDOC_MAX_LENGTH = 5 * 1024 * 1024

export const HTML_PREVIEW_AUTO_HEIGHT_MESSAGE_TYPE = 'tr-markdown-html-preview:auto-height'
