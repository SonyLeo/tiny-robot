import { defineConfig, devices } from '@playwright/experimental-ct-vue'
import baseConfig from './playwright-ct.config'

const spikeArtifactsDir = '.cache/playwright-ct-phase4-highlight-spike'

export default defineConfig({
  ...baseConfig,
  testDir: './src/phase4-highlight-spike',
  outputDir: `${spikeArtifactsDir}/test-results`,
  reporter: 'line',
  use: {
    ...baseConfig.use,
    ctCacheDir: `${spikeArtifactsDir}/cache`,
    ctPort: 4318,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
