import { defineConfig } from 'vitest/config'

/**
 * Fast, browser-independent contracts for Markdown's pure stream helpers.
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
      ],
      exclude: ['**/*.d.ts'],
      thresholds: {
        lines: 95,
        functions: 95,
        statements: 95,
        branches: 90,
      },
    },
  },
})
