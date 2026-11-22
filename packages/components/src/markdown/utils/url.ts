export type TrMarkdownUrlKind = 'link' | 'image' | 'media'

const HTML_ENTITY_RE = /&(?:#x([\da-f]+)|#(\d+)|(colon|newline|tab|sol|semi));?/gi
const SCHEME_RE = /^[a-z][a-z\d+.-]*:/i
const CONTROL_AND_SPACE_RE = /[\u0000-\u0020\u007f-\u009f]/g
const DISALLOWED_DATA_IMAGE_RE = /^data\s*:\s*image\s*\/\s*(?:svg|svg\+xml)(?:[;,]|$)/i
const SAFE_DATA_IMAGE_RE = /^data\s*:\s*image\s*\/\s*(?:avif|gif|jpeg|jpg|png|webp)(?:[;,]|$)/i

const decodeHtmlEntities = (value: string) => {
  return value.replace(HTML_ENTITY_RE, (raw, hex, decimal, named) => {
    if (hex) {
      const codePoint = Number.parseInt(hex, 16)
      return codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : raw
    }

    if (decimal) {
      const codePoint = Number.parseInt(decimal, 10)
      return codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : raw
    }

    switch (String(named).toLowerCase()) {
      case 'colon':
        return ':'
      case 'newline':
        return '\n'
      case 'tab':
        return '\t'
      case 'sol':
        return '/'
      case 'semi':
        return ';'
      default:
        return raw
    }
  })
}

const decodeUrlCandidate = (value: string) => decodeHtmlEntities(value)

const normalizeSchemeCandidate = (value: string) => {
  const withoutControls = value.replace(CONTROL_AND_SPACE_RE, '')
  const colonIndex = withoutControls.indexOf(':')
  const schemeSource = colonIndex === -1 ? withoutControls : withoutControls.slice(0, colonIndex)

  let decodedScheme = schemeSource
  try {
    decodedScheme = decodeURIComponent(schemeSource)
  } catch {
    // Keep malformed percent escapes for the unknown-scheme rejection below.
  }

  return colonIndex === -1 ? withoutControls : `${decodedScheme}:${withoutControls.slice(colonIndex + 1)}`
}

const isAllowedProtocol = (candidate: string, kind: TrMarkdownUrlKind) => {
  const firstColon = candidate.indexOf(':')
  if (firstColon >= 0 && candidate.slice(0, firstColon).includes('&')) {
    return false
  }

  // A malformed/encoded scheme must not silently become a relative URL.
  if (/^[^/?#]*:/.test(candidate) && !SCHEME_RE.test(candidate)) {
    return false
  }

  const scheme = candidate.match(SCHEME_RE)?.[0].slice(0, -1).toLowerCase()

  if (!scheme) {
    return true
  }

  if (scheme === 'http' || scheme === 'https') {
    return true
  }

  if (kind === 'link' && scheme === 'mailto') {
    return true
  }

  if (kind === 'image' && scheme === 'data') {
    return SAFE_DATA_IMAGE_RE.test(candidate) && !DISALLOWED_DATA_IMAGE_RE.test(candidate)
  }

  return false
}

/**
 * Validate untrusted URLs at the last built-in renderer boundary.
 * The returned value preserves the input spelling for allowed URLs, while
 * rejecting control/entity/percent encoded protocol bypasses before Vue binds it.
 */
export const sanitizeMarkdownUrl = (value: unknown, kind: TrMarkdownUrlKind): string | undefined => {
  if (typeof value !== 'string' || !value) {
    return
  }

  const candidate = normalizeSchemeCandidate(decodeUrlCandidate(value))
  if (!candidate || !isAllowedProtocol(candidate, kind)) {
    return
  }

  if (SCHEME_RE.test(candidate)) {
    try {
      const parsed = new URL(candidate, 'https://tiny-robot.invalid')
      if (parsed.protocol === 'data:') {
        return value
      }
    } catch {
      return
    }
  }

  return value
}
