import { defineConfig } from '@playwright/experimental-ct-vue'
import baseConfig from './playwright-ct.config'

// R6d diagnostic config. Reproduce with:
// pnpm -F tiny-robot-test exec playwright test -c playwright-markdown-bubble-ct.config.ts --workers=1 --reporter=line src/markdown-ct/bubble-markdown-compat.spec.ts
// Current baseline: 1 passed, 3 failed. Failures are retained in the spec; no skip/xfail.
export default defineConfig({
  ...baseConfig,
  outputDir: './test-results/bubble-markdown-compat',
  use: {
    ...baseConfig.use,
    ctPort: 4320,
    ctCacheDir: './playwright/.cache/bubble-markdown-compat',
  },
})
