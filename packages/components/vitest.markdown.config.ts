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
        'src/markdown/parser/markdownItAdapter.ts',
      ],
      exclude: ['**/*.d.ts'],
      thresholds: {
        lines: 80,
        functions: 90,
        statements: 80,
        branches: 75,
      },
    },
  },
})
