import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const createJavaScriptRegexEngine = vi.fn(() => ({ kind: 'javascript' }))
  const createOnigurumaEngine = vi.fn(async () => ({ kind: 'oniguruma' }))
  const codeToHtml = vi.fn(async (code: string, _options: Record<string, unknown>) => `<pre>${code}</pre>`)
  const loadedShikiModules: Array<{
    kind: 'lang' | 'theme'
    requested: string
    name?: string
    scopeName?: string
    type?: string
  }> = []
  const highlightJsLanguageModules = {
    bash: vi.fn(),
    css: vi.fn(),
    diff: vi.fn(),
    javascript: vi.fn(),
    json: vi.fn(),
    markdown: vi.fn(),
    python: vi.fn(),
    sql: vi.fn(),
    typescript: vi.fn(),
    xml: vi.fn(),
    yaml: vi.fn(),
  }
  const createdBundledHighlighter = vi.fn(
    (options: {
      engine: () => Promise<unknown>
      langs: Record<string, () => Promise<unknown>>
      themes: Record<string, () => Promise<unknown>>
    }) => ({ options }),
  )
  const createSingletonShorthands = vi.fn(
    (highlighter: {
      options: {
        engine: () => Promise<unknown>
        langs: Record<string, () => Promise<unknown>>
        themes: Record<string, () => Promise<unknown>>
      }
    }) => {
      let enginePromise: Promise<unknown> | undefined
      const sharedCodeToHtml = vi.fn(async (code: string, options: Record<string, unknown>) => {
        enginePromise ||= highlighter.options.engine()
        await enginePromise
        const lang = options.lang as string
        const theme = options.theme as string
        const langLoader = highlighter.options.langs[lang]
        const themeLoader = highlighter.options.themes[theme]
        if (langLoader) {
          const languageModule = (await langLoader()) as {
            default?: { name?: string; scopeName?: string } | Array<{ name?: string; scopeName?: string }>
          }
          const language = Array.isArray(languageModule.default)
            ? languageModule.default.find((entry) => entry.name === lang) || languageModule.default[0]
            : languageModule.default
          loadedShikiModules.push({
            kind: 'lang',
            requested: lang,
            name: language?.name,
            scopeName: language?.scopeName,
          })
        }
        if (themeLoader) {
          const themeModule = (await themeLoader()) as { default?: { name?: string; type?: string } }
          loadedShikiModules.push({
            kind: 'theme',
            requested: theme,
            name: themeModule.default?.name,
            type: themeModule.default?.type,
          })
        }
        return codeToHtml(code, options)
      })
      return { codeToHtml: sharedCodeToHtml }
    },
  )

  return {
    codeToHtml,
    createJavaScriptRegexEngine,
    createOnigurumaEngine,
    createdBundledHighlighter,
    createSingletonShorthands,
    transformerNotationDiff: vi.fn(() => ({ name: 'diff' })),
    transformerNotationFocus: vi.fn(() => ({ name: 'focus' })),
    transformerNotationHighlight: vi.fn(() => ({ name: 'highlight' })),
    transformerNotationWordHighlight: vi.fn(() => ({ name: 'word' })),
    transformerNotationErrorLevel: vi.fn(() => ({ name: 'error' })),
    highlight: vi.fn(() => ({ value: '<span>highlighted</span>' })),
    getLanguage: vi.fn(() => true),
    registerLanguage: vi.fn(),
    highlightJsLanguageModules,
    loadedShikiModules,
  }
})

vi.mock('highlight.js/lib/core', () => ({
  default: {
    getLanguage: mocks.getLanguage,
    registerLanguage: mocks.registerLanguage,
    highlight: mocks.highlight,
  },
}))
vi.mock('highlight.js/lib/languages/bash', () => ({ default: mocks.highlightJsLanguageModules.bash }))
vi.mock('highlight.js/lib/languages/css', () => ({ default: mocks.highlightJsLanguageModules.css }))
vi.mock('highlight.js/lib/languages/diff', () => ({ default: mocks.highlightJsLanguageModules.diff }))
vi.mock('highlight.js/lib/languages/javascript', () => ({ default: mocks.highlightJsLanguageModules.javascript }))
vi.mock('highlight.js/lib/languages/json', () => ({ default: mocks.highlightJsLanguageModules.json }))
vi.mock('highlight.js/lib/languages/markdown', () => ({ default: mocks.highlightJsLanguageModules.markdown }))
vi.mock('highlight.js/lib/languages/python', () => ({ default: mocks.highlightJsLanguageModules.python }))
vi.mock('highlight.js/lib/languages/sql', () => ({ default: mocks.highlightJsLanguageModules.sql }))
vi.mock('highlight.js/lib/languages/typescript', () => ({ default: mocks.highlightJsLanguageModules.typescript }))
vi.mock('highlight.js/lib/languages/xml', () => ({ default: mocks.highlightJsLanguageModules.xml }))
vi.mock('highlight.js/lib/languages/yaml', () => ({ default: mocks.highlightJsLanguageModules.yaml }))
vi.mock('shiki/core', () => ({
  createdBundledHighlighter: mocks.createdBundledHighlighter,
  createSingletonShorthands: mocks.createSingletonShorthands,
}))
vi.mock('shiki/engine/javascript', () => ({ createJavaScriptRegexEngine: mocks.createJavaScriptRegexEngine }))
vi.mock('shiki/engine/oniguruma', () => ({ createOnigurumaEngine: mocks.createOnigurumaEngine }))
vi.mock('shiki/wasm', () => ({ default: vi.fn() }))
vi.mock('@shikijs/transformers', () => ({
  transformerNotationDiff: mocks.transformerNotationDiff,
  transformerNotationFocus: mocks.transformerNotationFocus,
  transformerNotationHighlight: mocks.transformerNotationHighlight,
  transformerNotationWordHighlight: mocks.transformerNotationWordHighlight,
  transformerNotationErrorLevel: mocks.transformerNotationErrorLevel,
}))

const loadHighlight = async () => import('./highlight')

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  vi.clearAllMocks()
  mocks.loadedShikiModules.length = 0
})

describe('highlightCode Shiki engine routing', () => {
  it('keeps the default and inline paths away from the WASM engine', async () => {
    const { highlightCode } = await loadHighlight()

    await highlightCode('const value = 1', { language: 'typescript' })
    await highlightCode('const value = 1', {
      display: 'inline',
      enableTransformer: true,
      engine: 'shiki',
      language: 'typescript',
    })

    expect(mocks.createOnigurumaEngine).not.toHaveBeenCalled()
    expect(mocks.createJavaScriptRegexEngine).not.toHaveBeenCalled()
    expect(mocks.createdBundledHighlighter).not.toHaveBeenCalled()
    expect(mocks.highlight).toHaveBeenCalledTimes(2)
  })

  it('shares the Oniguruma singleton for concurrent transformed block renders', async () => {
    const { highlightCode } = await loadHighlight()
    const options = { enableTransformer: true, engine: 'shiki' as const, language: 'typescript' }

    const [first, second] = await Promise.all([highlightCode('first', options), highlightCode('second', options)])

    expect(first).toContain('first')
    expect(second).toContain('second')
    expect(mocks.createOnigurumaEngine).toHaveBeenCalledTimes(1)
    expect(mocks.createJavaScriptRegexEngine).not.toHaveBeenCalled()
    expect(mocks.createdBundledHighlighter).toHaveBeenCalledTimes(1)
    expect(mocks.transformerNotationDiff).toHaveBeenCalledTimes(2)
  })

  it('uses the ES2018 JavaScript engine and passes Shiki options through', async () => {
    const { highlightCode } = await loadHighlight()

    await highlightCode('const value = 1', {
      colorMode: 'dark',
      engine: 'shiki',
      language: 'typescript',
    })

    expect(mocks.createJavaScriptRegexEngine).toHaveBeenCalledWith({ target: 'ES2018' })
    expect(mocks.createOnigurumaEngine).not.toHaveBeenCalled()
    expect(mocks.codeToHtml).toHaveBeenCalledWith('const value = 1', {
      lang: 'typescript',
      theme: 'github-dark',
      transformers: undefined,
    })

    await highlightCode('const value = 2', {
      enableTransformer: true,
      engine: 'shiki',
      language: 'typescript',
    })

    expect(mocks.createOnigurumaEngine).toHaveBeenCalledTimes(1)
    expect(mocks.transformerNotationDiff).toHaveBeenCalledWith({ matchAlgorithm: 'v3' })
    expect(mocks.transformerNotationHighlight).toHaveBeenCalledWith({ matchAlgorithm: 'v3' })
    expect(mocks.transformerNotationFocus).toHaveBeenCalledWith({ matchAlgorithm: 'v3' })
    expect(mocks.transformerNotationWordHighlight).toHaveBeenCalledWith({ matchAlgorithm: 'v3' })
    expect(mocks.transformerNotationErrorLevel).toHaveBeenCalledWith({ matchAlgorithm: 'v3' })
    const transformedCall = mocks.codeToHtml.mock.calls.find(([code]) => code === 'const value = 2')
    expect(transformedCall?.[1]).toMatchObject({
      lang: 'typescript',
      theme: 'github-light',
      transformers: [{ name: 'diff' }, { name: 'highlight' }, { name: 'focus' }, { name: 'word' }, { name: 'error' }],
    })
  })

  it('loads only the requested Shiki language and theme modules', async () => {
    const { highlightCode } = await loadHighlight()
    const cases = [
      ['bash', 'shellscript', 'source.shell'],
      ['css', 'css', 'source.css'],
      ['javascript', 'javascript', 'source.js'],
      ['json', 'json', 'source.json'],
      ['markdown', 'markdown', 'text.html.markdown'],
      ['tsx', 'tsx', 'source.tsx'],
      ['typescript', 'typescript', 'source.ts'],
      ['xml', 'xml', 'text.xml'],
    ] as const

    for (const [language, name, scopeName] of cases) {
      await highlightCode(language, { engine: 'shiki', language })
      expect(mocks.loadedShikiModules.at(-2)).toMatchObject({ kind: 'lang', requested: language, name, scopeName })
      expect(mocks.loadedShikiModules.at(-1)).toMatchObject({
        kind: 'theme',
        requested: 'github-light',
        name: 'github-light',
        type: 'light',
      })
    }
    await highlightCode('dark', { colorMode: 'dark', engine: 'shiki', language: 'typescript' })

    expect(mocks.loadedShikiModules.at(-2)).toMatchObject({
      kind: 'lang',
      requested: 'typescript',
      name: 'typescript',
      scopeName: 'source.ts',
    })
    expect(mocks.loadedShikiModules.at(-1)).toMatchObject({
      kind: 'theme',
      requested: 'github-dark',
      name: 'github-dark',
      type: 'dark',
    })
    expect(
      mocks.loadedShikiModules.every(({ requested }) =>
        [
          'bash',
          'css',
          'javascript',
          'json',
          'markdown',
          'tsx',
          'typescript',
          'xml',
          'github-light',
          'github-dark',
        ].includes(requested),
      ),
    ).toBe(true)
  })

  it('falls back to Shiki text without loading an unrelated language module', async () => {
    const { highlightCode } = await loadHighlight()

    await highlightCode('unknown', { engine: 'shiki', language: 'not-a-language' })

    expect(mocks.codeToHtml).toHaveBeenCalledWith('unknown', expect.objectContaining({ lang: 'text' }))
    expect(mocks.loadedShikiModules).toEqual([
      { kind: 'theme', requested: 'github-light', name: 'github-light', type: 'light' },
    ])
  })

  it('isolates cache keys for engine and transformer choices', async () => {
    const { highlightCode } = await loadHighlight()
    const base = { engine: 'shiki' as const, language: 'typescript' }

    await highlightCode('same source', { ...base, enableTransformer: false })
    await highlightCode('same source', { ...base, enableTransformer: true })
    await highlightCode('same source', { ...base, enableTransformer: false })
    await highlightCode('same source', { ...base, colorMode: 'dark', enableTransformer: false })
    await highlightCode('same source', { engine: 'highlightjs', language: 'typescript' })

    expect(mocks.createJavaScriptRegexEngine).toHaveBeenCalledTimes(1)
    expect(mocks.createOnigurumaEngine).toHaveBeenCalledTimes(1)
    expect(mocks.createdBundledHighlighter).toHaveBeenCalledTimes(2)
    expect(mocks.codeToHtml).toHaveBeenCalledTimes(3)
    expect(mocks.highlight).toHaveBeenCalledTimes(1)
  })

  it('returns null when the official Oniguruma engine rejects', async () => {
    mocks.createOnigurumaEngine.mockRejectedValueOnce(new Error('WASM unavailable'))
    const { highlightCode } = await loadHighlight()

    await expect(
      highlightCode('broken', { enableTransformer: true, engine: 'shiki', language: 'typescript' }),
    ).resolves.toBeNull()
    await expect(highlightCode('still works', { engine: 'shiki', language: 'typescript' })).resolves.toContain(
      'still works',
    )

    expect(mocks.createOnigurumaEngine).toHaveBeenCalledTimes(1)
    expect(mocks.createJavaScriptRegexEngine).toHaveBeenCalledTimes(1)
    expect(mocks.highlight).not.toHaveBeenCalled()
  })

  it('returns null for an unknown Highlight.js language without invoking a highlighter', async () => {
    const { highlightCode } = await loadHighlight()

    await expect(highlightCode('unknown', { language: 'not-a-language' })).resolves.toBeNull()

    expect(mocks.highlight).not.toHaveBeenCalled()
    expect(mocks.createdBundledHighlighter).not.toHaveBeenCalled()
  })

  it('registers each supported Highlight.js language alias on demand', async () => {
    mocks.getLanguage.mockReturnValue(false)
    const { highlightCode } = await loadHighlight()
    const languages = [
      'bash',
      'css',
      'diff',
      'html',
      'javascript',
      'js',
      'json',
      'jsx',
      'markdown',
      'md',
      'py',
      'python',
      'sh',
      'shell',
      'sql',
      'ts',
      'tsx',
      'typescript',
      'xml',
      'yaml',
      'yml',
    ]

    await Promise.all(languages.map((language) => highlightCode(language, { language })))

    expect(mocks.registerLanguage).toHaveBeenCalledTimes(languages.length)
    expect(mocks.highlight).toHaveBeenCalledTimes(languages.length)
    const expectedModules = {
      bash: mocks.highlightJsLanguageModules.bash,
      css: mocks.highlightJsLanguageModules.css,
      diff: mocks.highlightJsLanguageModules.diff,
      html: mocks.highlightJsLanguageModules.xml,
      javascript: mocks.highlightJsLanguageModules.javascript,
      js: mocks.highlightJsLanguageModules.javascript,
      json: mocks.highlightJsLanguageModules.json,
      jsx: mocks.highlightJsLanguageModules.javascript,
      markdown: mocks.highlightJsLanguageModules.markdown,
      md: mocks.highlightJsLanguageModules.markdown,
      py: mocks.highlightJsLanguageModules.python,
      python: mocks.highlightJsLanguageModules.python,
      sh: mocks.highlightJsLanguageModules.bash,
      shell: mocks.highlightJsLanguageModules.bash,
      sql: mocks.highlightJsLanguageModules.sql,
      ts: mocks.highlightJsLanguageModules.typescript,
      tsx: mocks.highlightJsLanguageModules.typescript,
      typescript: mocks.highlightJsLanguageModules.typescript,
      xml: mocks.highlightJsLanguageModules.xml,
      yaml: mocks.highlightJsLanguageModules.yaml,
      yml: mocks.highlightJsLanguageModules.yaml,
    }
    for (const [language, module] of Object.entries(expectedModules)) {
      expect(mocks.registerLanguage).toHaveBeenCalledWith(language, module)
    }
  })

  it('evicts the oldest completed cache entry after reaching its limit', async () => {
    const { highlightCode } = await loadHighlight()

    for (let index = 0; index < 200; index += 1) {
      await highlightCode(`source-${index}`, { language: 'typescript' })
    }
    await highlightCode('source-200', { language: 'typescript' })
    await highlightCode('source-0', { language: 'typescript' })

    expect(mocks.highlight).toHaveBeenCalledTimes(202)
  })
})
