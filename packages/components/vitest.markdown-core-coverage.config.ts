import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/markdown/**/*.unit.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text'],
      reportsDirectory: './coverage/markdown-core',
      include: [
        'src/markdown/stream/markdownFenceScanner.ts',
        'src/markdown/stream/streamTokenPatch.ts',
        'src/markdown/stream/grapheme.ts',
        'src/markdown/stream/useStreamTokenScheduler.ts',
        'src/markdown/parser/markdownItAdapter.ts',
        'src/markdown/utils/url.ts',
        'src/markdown/composables/useClipboardState.ts',
        'src/markdown/components/mermaid/renderMermaid.ts',
      ],
      exclude: ['**/*.d.ts'],
      thresholds: {
        perFile: true,
        lines: 95,
        functions: 95,
        statements: 95,
        branches: 90,
      },
    },
  },
})
