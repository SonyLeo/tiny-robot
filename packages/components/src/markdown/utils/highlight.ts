import type { TrMarkdownCodeHighlightEngine } from '../index.type'
import { getCodeLanguageMeta, normalizeCodeLanguage } from './code'

type HighlightCoreModule = typeof import('highlight.js/lib/core')
type ShikiCoreModule = typeof import('shiki/core')
type ShikiTransformersModule = typeof import('@shikijs/transformers')
type ShikiRegexEngine = import('shiki/core').RegexEngine
type ShikiTheme = 'github-dark' | 'github-light'
type ShikiCodeToHtml = (
  code: string,
  options: {
    lang: string
    theme: ShikiTheme
    transformers?: unknown[]
  },
) => Promise<string>

export interface HighlightCodeOptions {
  language?: string
  engine?: TrMarkdownCodeHighlightEngine
  enableTransformer?: boolean
  display?: 'block' | 'inline'
  colorMode?: 'light' | 'dark'
}

let highlightCorePromise: Promise<HighlightCoreModule> | null = null
let shikiJavaScriptCodeToHtmlPromise: Promise<ShikiCodeToHtml> | null = null
let shikiOnigurumaCodeToHtmlPromise: Promise<ShikiCodeToHtml> | null = null
let shikiTransformersPromise: Promise<ShikiTransformersModule> | null = null

const highlightCache = new Map<string, Promise<string | null>>()
const MAX_HIGHLIGHT_CACHE_SIZE = 200

const shikiLanguageModules = {
  bash: () => import('@shikijs/langs/bash'),
  css: () => import('@shikijs/langs/css'),
  diff: () => import('@shikijs/langs/diff'),
  html: () => import('@shikijs/langs/html'),
  javascript: () => import('@shikijs/langs/javascript'),
  json: () => import('@shikijs/langs/json'),
  jsx: () => import('@shikijs/langs/jsx'),
  markdown: () => import('@shikijs/langs/markdown'),
  tsx: () => import('@shikijs/langs/tsx'),
  typescript: () => import('@shikijs/langs/typescript'),
  xml: () => import('@shikijs/langs/xml'),
} as const

const shikiThemeModules = {
  'github-dark': () => import('@shikijs/themes/github-dark'),
  'github-light': () => import('@shikijs/themes/github-light'),
} as const

const supportedShikiLanguages = new Set<string>(Object.keys(shikiLanguageModules))

const languageModules = {
  bash: () => import('highlight.js/lib/languages/bash'),
  css: () => import('highlight.js/lib/languages/css'),
  diff: () => import('highlight.js/lib/languages/diff'),
  html: () => import('highlight.js/lib/languages/xml'),
  javascript: () => import('highlight.js/lib/languages/javascript'),
  js: () => import('highlight.js/lib/languages/javascript'),
  json: () => import('highlight.js/lib/languages/json'),
  jsx: () => import('highlight.js/lib/languages/javascript'),
  markdown: () => import('highlight.js/lib/languages/markdown'),
  md: () => import('highlight.js/lib/languages/markdown'),
  py: () => import('highlight.js/lib/languages/python'),
  python: () => import('highlight.js/lib/languages/python'),
  sh: () => import('highlight.js/lib/languages/bash'),
  shell: () => import('highlight.js/lib/languages/bash'),
  sql: () => import('highlight.js/lib/languages/sql'),
  ts: () => import('highlight.js/lib/languages/typescript'),
  tsx: () => import('highlight.js/lib/languages/typescript'),
  typescript: () => import('highlight.js/lib/languages/typescript'),
  xml: () => import('highlight.js/lib/languages/xml'),
  yaml: () => import('highlight.js/lib/languages/yaml'),
  yml: () => import('highlight.js/lib/languages/yaml'),
} as const

const ensureHighlightCacheSize = () => {
  while (highlightCache.size > MAX_HIGHLIGHT_CACHE_SIZE) {
    const firstKey = highlightCache.keys().next().value
    if (!firstKey) break
    highlightCache.delete(firstKey)
  }
}

const readHighlightCache = (key: string, factory: () => Promise<string | null>) => {
  const cached = highlightCache.get(key)
  if (cached) return cached

  const promise = factory()
  highlightCache.set(key, promise)
  ensureHighlightCacheSize()
  return promise
}

const getHighlightCore = async () => {
  if (!highlightCorePromise) {
    highlightCorePromise = import('highlight.js/lib/core')
  }

  return highlightCorePromise
}

const createShikiCodeToHtml = (shiki: ShikiCoreModule, engine: () => Promise<ShikiRegexEngine>) => {
  const createHighlighter = shiki.createdBundledHighlighter({
    langs: shikiLanguageModules,
    themes: shikiThemeModules,
    engine,
  })

  const { codeToHtml } = shiki.createSingletonShorthands(createHighlighter)
  return codeToHtml as ShikiCodeToHtml
}

const getShikiJavaScriptCodeToHtml = async () => {
  if (!shikiJavaScriptCodeToHtmlPromise) {
    shikiJavaScriptCodeToHtmlPromise = (async () => {
      const [shiki, { createJavaScriptRegexEngine }] = await Promise.all([
        import('shiki/core'),
        import('shiki/engine/javascript'),
      ])

      return createShikiCodeToHtml(shiki, async () => createJavaScriptRegexEngine({ target: 'ES2018' }))
    })()
  }

  return shikiJavaScriptCodeToHtmlPromise
}

const getShikiOnigurumaCodeToHtml = async () => {
  if (!shikiOnigurumaCodeToHtmlPromise) {
    shikiOnigurumaCodeToHtmlPromise = (async () => {
      const [shiki, { createOnigurumaEngine }, wasm] = await Promise.all([
        import('shiki/core'),
        import('shiki/engine/oniguruma'),
        import('shiki/wasm'),
      ])

      return createShikiCodeToHtml(shiki, async () => createOnigurumaEngine(wasm.default))
    })()
  }

  return shikiOnigurumaCodeToHtmlPromise
}

const ensureHighlightJsLanguage = async (language?: string) => {
  const normalized = normalizeCodeLanguage(language)
  if (!normalized) return 'plaintext'

  const loader = languageModules[normalized as keyof typeof languageModules]
  if (!loader) return 'plaintext'

  const hljs = await getHighlightCore()
  if (!hljs.default.getLanguage(normalized)) {
    const mod = await loader()
    hljs.default.registerLanguage(normalized, mod.default)
  }

  return normalized
}

const highlightWithHighlightJs = async (code: string, options: HighlightCodeOptions) => {
  const lang = await ensureHighlightJsLanguage(options.language)
  if (lang === 'plaintext') {
    return null
  }

  const hljs = await getHighlightCore()
  const { value } = hljs.default.highlight(code, {
    language: lang,
    ignoreIllegals: true,
  })

  if (options.display === 'inline') {
    return `<code class="hljs language-${lang}">${value}</code>`
  }

  return `<code class="hljs language-${lang}">${value}</code>`
}

const highlightWithShiki = async (code: string, options: HighlightCodeOptions) => {
  const { shiki: shikiLanguage } = getCodeLanguageMeta(options.language)
  const normalizedLanguage = shikiLanguage && supportedShikiLanguages.has(shikiLanguage) ? shikiLanguage : 'text'
  const theme: ShikiTheme = options.colorMode === 'dark' ? 'github-dark' : 'github-light'
  const codeToHtml = options.enableTransformer
    ? await getShikiOnigurumaCodeToHtml()
    : await getShikiJavaScriptCodeToHtml()
  const transformerOptions = {
    matchAlgorithm: 'v3' as const,
  }

  const transformers = options.enableTransformer
    ? await getShikiTransformers().then((module) => [
        module.transformerNotationDiff(transformerOptions),
        module.transformerNotationHighlight(transformerOptions),
        module.transformerNotationFocus(transformerOptions),
        module.transformerNotationWordHighlight(transformerOptions),
        module.transformerNotationErrorLevel(transformerOptions),
      ])
    : undefined

  return codeToHtml(code, {
    lang: normalizedLanguage,
    theme,
    transformers,
  })
}

export const highlightCode = async (code: string, options: HighlightCodeOptions = {}) => {
  const {
    colorMode = 'light',
    display = 'block',
    enableTransformer = false,
    engine = 'highlightjs',
    language,
  } = options

  const cacheKey = [
    engine,
    display,
    engine === 'shiki' && display === 'block' ? colorMode : 'static',
    enableTransformer ? '1' : '0',
    normalizeCodeLanguage(language),
    code,
  ].join('::')

  return readHighlightCache(cacheKey, async () => {
    try {
      if (engine === 'shiki' && display === 'block') {
        return await highlightWithShiki(code, {
          colorMode,
          display,
          enableTransformer,
          engine,
          language,
        })
      }

      return await highlightWithHighlightJs(code, {
        colorMode,
        display,
        enableTransformer,
        engine,
        language,
      })
    } catch {
      return null
    }
  })
}

const getShikiTransformers = async () => {
  if (!shikiTransformersPromise) {
    shikiTransformersPromise = import('@shikijs/transformers')
  }

  return shikiTransformersPromise
}
