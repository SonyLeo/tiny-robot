import { defineConfig } from 'vitest/config'

/**
 * Browser-independent contracts for Markdown algorithms and parser mapping.
 * DOM and Vue lifecycle behavior remains covered by the Playwright CT suite.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/markdown/**/*.unit.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: './coverage/markdown-unit',
      include: [
        'src/markdown/stream/markdownFenceScanner.ts',
        'src/markdown/stream/streamTokenPatch.ts',
        'src/markdown/stream/grapheme.ts',
        'src/markdown/stream/useStreamTokenScheduler.ts',
        'src/markdown/stream/useIncompleteMarkdown.ts',
        'src/markdown/stream/useMarkdownSmoother.ts',
        'src/markdown/stream/useMarkdownStreamState.ts',
        'src/markdown/stream/useStreamRevealQueue.ts',
        'src/markdown/stream/streamProfiler.ts',
        'src/markdown/parser/markdownItAdapter.ts',
        'src/markdown/utils/url.ts',
        'src/markdown/utils/highlight.ts',
        'src/markdown/components/mermaid/renderMermaid.ts',
        'src/markdown/utils/citations.ts',
        'src/markdown/utils/footnotes.ts',
        'src/markdown/components/html-preview/utils.ts',
        'src/markdown/components/math/useKatexRenderer.ts',
        'src/markdown/composables/useClipboardState.ts',
      ],
      exclude: ['**/*.d.ts'],
      thresholds: {
        lines: 80,
        functions: 90,
        statements: 80,
        branches: 75,
        'src/markdown/utils/highlight.ts': {
          lines: 90,
          functions: 90,
          statements: 90,
          branches: 85,
        },
        'src/markdown/stream/streamProfiler.ts': {
          lines: 95,
          functions: 95,
          statements: 95,
          branches: 90,
        },
        'src/markdown/stream/useStreamRevealQueue.ts': {
          lines: 95,
          functions: 95,
          statements: 95,
          branches: 90,
        },
      },
    },
  },
})
