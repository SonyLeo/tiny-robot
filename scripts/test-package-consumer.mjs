import { createRequire } from 'node:module'
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { gzipSync } from 'node:zlib'
import { preserveEvidence } from './test-package-consumer-evidence.mjs'

const scriptDir = resolve(fileURLToPath(new URL('.', import.meta.url)))
const repo = resolve(scriptDir, '..')
const pnpmVersion = '9.15.0'
const consumerVueVersion = process.env.TINY_ROBOT_CONSUMER_VUE_VERSION || '3.5.46'
const evidenceDirectory = process.env.TINY_ROBOT_CONSUMER_EVIDENCE_DIR
const transformerSource = [
  'const highlighted = true // [!code highlight]',
  'const focused = true // [!code focus]',
  'const added = true // [!code ++]',
  'const removed = true // [!code --]',
  "const literal = '// [!code ++]'",
].join('\n')
const consumerFiles = {
  'index.html':
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>Packaged TinyRobot Markdown</title><div id="app"></div><script type="module" src="/main.js"></script></html>\n',
  'index-csp.html':
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; connect-src \'self\'"><title>Packaged TinyRobot Markdown CSP</title><div id="app"></div><script type="module" src="/main.js"></script></html>\n',
  'index-csp-wasm.html':
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'wasm-unsafe-eval\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; connect-src \'self\'"><title>Packaged TinyRobot Markdown CSP WASM</title><div id="app"></div><script type="module" src="/main.js"></script></html>\n',
  'main.js': `import { createApp, h, ref } from 'vue'
import { TrMarkdown, TrThemeProvider } from '@opentiny/tiny-robot'
import '@opentiny/tiny-robot/dist/style.css'

const params = new URLSearchParams(location.search)
const mode = params.get('mode') || 'interactive'
const transformerSource = [
  'const highlighted = true // [!code highlight]',
  'const focused = true // [!code focus]',
  'const added = true // [!code ++]',
  'const removed = true // [!code --]',
  "const literal = '// [!code ++]'",
].join('\\n')
const fence = (language, source) => String.fromCharCode(96).repeat(3) + language + '\\n' + source + '\\n' + String.fromCharCode(96).repeat(3)
const specialMode = ['transformer', 'csp', 'csp-wasm', 'wasm-404', 'wasm-abort'].includes(mode)
const content = ref(
  specialMode
    ? fence('ts', transformerSource)
    : '# Packed Markdown\\n\\n3. Real ordered list\\n4. Next item\\n\\n![Desk setup](data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs= "Desk setup")',
)
const engine = ref(specialMode ? 'shiki' : 'highlightjs')
const enableTransformer = ref(specialMode)
window.__tinyRobotConsumer = { copied: null, unhandledrejections: [], securitypolicyviolations: [] }
window.addEventListener('unhandledrejection', (event) => window.__tinyRobotConsumer.unhandledrejections.push(String(event.reason?.message || event.reason)))
window.addEventListener('securitypolicyviolation', (event) => window.__tinyRobotConsumer.securitypolicyviolations.push({ blockedURI: event.blockedURI, violatedDirective: event.violatedDirective, effectiveDirective: event.effectiveDirective }))
createApp({
  setup() {
    return () => h(TrThemeProvider, { colorMode: 'dark' }, {
      default: () => [
        mode === 'interactive' ? h('button', { id: 'show-code', onClick: () => { content.value += '\\n\\n' + fence('ts', 'const ready = true') } }, 'Show code') : null,
        mode === 'interactive' ? h('button', { id: 'show-python', onClick: () => { content.value += '\\n\\n' + fence('python', 'def ready():\\n    return True') } }, 'Show Python') : null,
        mode === 'interactive' ? h('button', { id: 'switch-engine', onClick: () => { engine.value = 'shiki' } }, 'Switch engine') : null,
        h(TrMarkdown, {
          content: content.value,
          code: { blockMode: 'full', highlight: { enableTransformer: enableTransformer.value, engine: engine.value } },
          features: { imageGallery: { enabled: true } },
        }),
      ],
    })
  },
}).mount('#app')
`,
}

const run = (command, args, cwd, options = {}) => {
  return execFileSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: options.stdio || 'pipe',
    maxBuffer: 10 * 1024 * 1024,
  })
}

const readPackedManifest = (archive) => {
  return JSON.parse(run('tar', ['-xOzf', archive, 'package/package.json'], repo))
}

const findInstalledVueVersions = (root) => {
  const nodeModules = join(root, 'node_modules')
  const pnpmStore = join(nodeModules, '.pnpm')
  const backingManifests = existsSync(pnpmStore)
    ? readdirSync(pnpmStore)
        .filter((entry) => entry.startsWith('vue@'))
        .map((entry) => join(pnpmStore, entry, 'node_modules/vue/package.json'))
        .filter((manifestPath) => existsSync(manifestPath))
    : [join(nodeModules, 'vue/package.json')]
  const versions = backingManifests.map((manifestPath) => JSON.parse(readFileSync(manifestPath, 'utf8')).version)
  const rootVersion = JSON.parse(readFileSync(join(nodeModules, 'vue/package.json'), 'utf8')).version
  return { backingManifests, rootVersion, versions }
}

const pack = (workspace, packDir) => {
  const { name, version } = JSON.parse(readFileSync(join(repo, workspace, 'package.json'), 'utf8'))
  run('pnpm', ['-C', workspace, 'pack', '--pack-destination', packDir], repo, { stdio: 'inherit' })
  return join(packDir, `${name.replace(/^@/, '').replace('/', '-')}-${version}.tgz`)
}

const consumerViteConfig = `import { writeFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    modulePreload: false,
  },
  plugins: [{
    name: 'tiny-robot-shiki-module-audit',
    generateBundle(_options, bundle) {
      const modules = {}
      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type === 'chunk') {
          modules[fileName] = Object.keys(item.modules).map((id) => id.replaceAll('\\\\', '/'))
        }
      }
      writeFileSync('tiny-robot-module-audit.json', JSON.stringify(modules, null, 2))
    },
  }],
})
`

const { chromium } = createRequire(join(repo, 'packages/test/package.json'))('@playwright/test')

const waitForResponseBodies = async (pending) => {
  await Promise.allSettled(pending)
}

const waitUntil = async (predicate, label, timeoutMs = 15_000) => {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${label}`)
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

const getAuditChunks = (audit, predicate) => {
  const chunks = new Set()
  for (const [fileName, modules] of Object.entries(audit)) {
    if (modules.some((id) => predicate(id))) chunks.add(fileName)
  }
  return [...chunks]
}

const packageModule = (packageName, fileName) => (id) =>
  id.includes(`/node_modules/${packageName}/`) && id.includes(`/dist/${fileName}`)

const getChunkUrls = (port, chunkNames) =>
  new Set(chunkNames.map((chunkName) => `http://127.0.0.1:${port}/${chunkName.replace(/^\//, '')}`))

const getLoadedChunkStats = (records, chunkUrls) =>
  records
    .filter((record) => chunkUrls.has(record.url) && record.status === 200 && typeof record.body === 'string')
    .map((record) => ({
      gzipBytes: gzipSync(Buffer.from(record.body)).byteLength,
      rawBytes: Buffer.byteLength(record.body),
      url: record.url,
    }))

const assertNoBrowserErrors = (label, pageErrors, unhandledRejections) => {
  if (pageErrors.length || unhandledRejections.length) {
    throw new Error(`${label} browser errors:\n${[...pageErrors, ...unhandledRejections].join('\n')}`)
  }
}

const smoke = async () => {
  if (run('pnpm', ['--version'], repo).trim() !== pnpmVersion) {
    throw new Error(`This smoke requires pnpm ${pnpmVersion}`)
  }

  const staging = mkdtempSync(join(tmpdir(), 'tiny-robot-markdown-consumer-'))
  const packDir = mkdtempSync(join(tmpdir(), 'tiny-robot-markdown-pack-'))
  let outcome = 'failed'
  let failureError
  let evidenceResult
  let svgArchive
  let componentArchive
  let svgManifest
  let componentManifest
  let preview
  let browser
  try {
    svgArchive = pack('packages/svgs', packDir)
    componentArchive = pack('packages/components', packDir)
    svgManifest = readPackedManifest(svgArchive)
    componentManifest = readPackedManifest(componentArchive)
    const workspaceRefs = JSON.stringify(componentManifest).match(/workspace:/g) || []
    if (workspaceRefs.length > 0) throw new Error('Packed component manifest still contains workspace: references')
    if (componentManifest.dependencies?.['@opentiny/tiny-robot-svgs'] !== svgManifest.version) {
      throw new Error('Packed component manifest did not rewrite the SVG workspace dependency to its package version')
    }

    const componentPackageName = componentManifest.name
    const svgPackageName = svgManifest.name
    const componentFile = basename(componentArchive)
    const svgFile = basename(svgArchive)
    copyFileSync(componentArchive, join(staging, componentFile))
    copyFileSync(svgArchive, join(staging, svgFile))
    writeFileSync(join(staging, 'index.html'), consumerFiles['index.html'])
    writeFileSync(join(staging, 'main.js'), consumerFiles['main.js'])
    writeFileSync(join(staging, 'vite.config.js'), consumerViteConfig)
    writeFileSync(
      join(staging, 'package.json'),
      `${JSON.stringify(
        {
          name: 'tiny-robot-markdown-consumer-smoke',
          private: true,
          type: 'module',
          dependencies: {
            [componentPackageName]: `file:${componentFile}`,
            [svgPackageName]: `file:${svgFile}`,
            dompurify: '3.4.18',
            'markdown-it': '14.3.3',
            vue: consumerVueVersion,
          },
          devDependencies: { vite: '5.4.21' },
          pnpm: { overrides: { [svgPackageName]: `file:${svgFile}` } },
          packageManager: `pnpm@${pnpmVersion}`,
        },
        null,
        2,
      )}\n`,
    )

    run('pnpm', ['install', '--strict-peer-dependencies', '--ignore-scripts', '--reporter=append-only'], staging, {
      stdio: 'inherit',
    })
    const installedManifest = JSON.parse(
      readFileSync(join(staging, 'node_modules/@opentiny/tiny-robot/package.json'), 'utf8'),
    )
    if (JSON.stringify(installedManifest).includes('workspace:')) {
      throw new Error('Installed TinyRobot package manifest still contains workspace: references')
    }
    const installedVue = findInstalledVueVersions(staging)
    if (
      installedVue.backingManifests.length !== 1 ||
      installedVue.rootVersion !== consumerVueVersion ||
      installedVue.versions[0] !== consumerVueVersion
    ) {
      throw new Error(
        `Consumer staging must contain exactly one Vue ${consumerVueVersion} backing package; root=${installedVue.rootVersion || 'none'}, backings=${installedVue.versions.join(', ') || 'none'}`,
      )
    }

    run('pnpm', ['exec', 'vite', 'build'], staging, { stdio: 'inherit' })
    const builtIndex = readFileSync(join(staging, 'dist/index.html'), 'utf8')
    writeFileSync(
      join(staging, 'dist/index-csp.html'),
      builtIndex.replace(
        '<title>',
        "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'\"><title>",
      ),
    )
    writeFileSync(
      join(staging, 'dist/index-csp-wasm.html'),
      builtIndex.replace(
        '<title>',
        "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'\"><title>",
      ),
    )
    const moduleAudit = JSON.parse(readFileSync(join(staging, 'tiny-robot-module-audit.json'), 'utf8'))
    const javaScriptEngineChunks = getAuditChunks(moduleAudit, (id) =>
      id.includes('/node_modules/@shikijs/engine-javascript/'),
    )
    const onigurumaEngineChunks = getAuditChunks(moduleAudit, packageModule('@shikijs/engine-oniguruma', 'index.mjs'))
    const onigurumaWasmChunks = getAuditChunks(
      moduleAudit,
      packageModule('@shikijs/engine-oniguruma', 'wasm-inlined.mjs'),
    )
    if (!javaScriptEngineChunks.length) {
      throw new Error(
        `Expected exactly one JavaScript Shiki engine chunk from module audit, got ${javaScriptEngineChunks.join(', ') || 'none'}; matching modules: ${
          Object.values(moduleAudit)
            .flat()
            .filter((id) => id.includes('engine-javascript'))
            .join(', ') || 'none'
        }`,
      )
    }
    if (!onigurumaEngineChunks.length || !onigurumaWasmChunks.length) {
      throw new Error(
        `Expected one official Oniguruma index and wasm-inlined chunk from module audit, got index=${onigurumaEngineChunks.join(', ') || 'none'}, wasm=${onigurumaWasmChunks.join(', ') || 'none'}`,
      )
    }
    const { preview: serve } = await import(pathToFileURL(join(staging, 'node_modules/vite/dist/node/index.js')))
    preview = await serve({ root: staging, configFile: false, preview: { host: '127.0.0.1', port: 0 } })
    const { port } = preview.httpServer.address()
    const ordinaryChunkUrls = getChunkUrls(port, javaScriptEngineChunks)
    const onigurumaGlueUrls = getChunkUrls(port, onigurumaEngineChunks)
    const wasmPayloadUrls = getChunkUrls(port, onigurumaWasmChunks)
    const channel = process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.env.CI ? undefined : 'chrome')
    browser = await chromium.launch({ channel })
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
    const pageErrors = []
    const responseUrls = new Set()
    const responseRecords = []
    const responseBodies = []
    const requests = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    page.on('request', (request) => requests.push(request.url()))
    page.on('response', (response) => {
      responseUrls.add(response.url())
      const record = {
        body: null,
        resourceType: response.request().resourceType(),
        status: response.status(),
        url: response.url(),
      }
      responseRecords.push(record)
      if (record.resourceType === 'script' && record.status === 200) {
        responseBodies.push(
          response
            .text()
            .then((body) => {
              record.body = body
            })
            .catch(() => undefined),
        )
      }
    })
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (value) => {
            window.__tinyRobotConsumer.copied = value
          },
        },
      })
    })
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' })
    await page.locator('h1').filter({ hasText: 'Packed Markdown' }).waitFor({ state: 'visible' })
    await page
      .locator('ol[start="3"] li')
      .first()
      .filter({ hasText: 'Real ordered list' })
      .waitFor({ state: 'visible' })
    if ((await page.locator('html[data-tr-color-mode="dark"]').count()) !== 1) {
      throw new Error('Consumer page did not apply the dark color mode')
    }
    const markdown = page.locator('.tr-markdown').first()
    await markdown.locator('[data-image-gallery-trigger="true"]').first().waitFor({ state: 'visible' })
    if ((await markdown.getAttribute('data-image-gallery-enabled')) !== 'true') {
      throw new Error('Consumer page did not enable the Markdown image gallery')
    }
    if ((await markdown.getAttribute('data-image-gallery-count')) !== '1') {
      throw new Error('Consumer page did not collect the Markdown image gallery item')
    }
    await markdown.locator('[data-image-gallery-trigger="true"]').first().click()
    const gallery = page.locator('[data-image-gallery="true"]').first()
    await gallery.waitFor({ state: 'visible' })
    await gallery
      .locator('.tr-markdown__image-gallery-caption')
      .filter({ hasText: 'Desk setup' })
      .waitFor({ state: 'visible' })
    await gallery.getByRole('button', { name: 'Close image gallery' }).click()
    await gallery.waitFor({ state: 'hidden' })

    const resourcesBeforeCode = new Set(responseUrls)
    if (
      [...resourcesBeforeCode].some((url) =>
        /(?:core|typescript|engine-javascript|github-dark|python)-[^/]+\.js/i.test(url),
      )
    ) {
      throw new Error(`Highlight engine resource loaded before code was shown:\n${[...resourcesBeforeCode].join('\n')}`)
    }
    await page.locator('#show-code').click()
    try {
      await page
        .locator('.tr-markdown__code-snippet-wrap, .tr-markdown__code-block-wrap')
        .first()
        .waitFor({ state: 'visible', timeout: 15_000 })
    } catch (error) {
      throw new Error(
        `${error.message}\nPost-click body text:\n${await page.locator('body').innerText()}\nPost-click HTML:\n${await page.locator('#app').innerHTML()}\nPage errors:\n${pageErrors.join('\n')}`,
      )
    }
    const typescriptBlock = page.locator('.tr-markdown__code-snippet-wrap, .tr-markdown__code-block-wrap').first()
    await typescriptBlock.locator('.hljs-keyword').waitFor({ state: 'visible', timeout: 15_000 })
    const resourcesAfterCode = new Set(responseUrls)
    const highlightResources = [...resourcesAfterCode].filter((url) => !resourcesBeforeCode.has(url))
    if (!highlightResources.some((url) => /typescript-[^/]+\.js/i.test(url))) {
      throw new Error(`Highlight.js chunks were not loaded after showing code:\n${highlightResources.join('\n')}`)
    }
    await page.locator('#show-python').click()
    const pythonBlock = page.locator('.tr-markdown__code-snippet-wrap, .tr-markdown__code-block-wrap').nth(1)
    await pythonBlock.locator('.hljs-keyword').first().waitFor({ state: 'visible', timeout: 15_000 })
    const resourcesAfterPython = new Set(responseUrls)
    const pythonResources = [...resourcesAfterPython].filter((url) => !resourcesAfterCode.has(url))
    if (!pythonResources.some((url) => /python-[^/]+\.js/i.test(url))) {
      throw new Error(`Python chunk was not loaded after showing Python code:\n${pythonResources.join('\n')}`)
    }
    await page.locator('#switch-engine').click()
    await typescriptBlock.locator('pre.shiki').waitFor({ state: 'visible', timeout: 15_000 })
    const resourcesAfterShiki = new Set(responseUrls)
    const shikiResources = [...resourcesAfterShiki].filter((url) => !resourcesAfterPython.has(url))
    if (![...ordinaryChunkUrls].some((url) => shikiResources.includes(url))) {
      throw new Error(
        `Shiki JavaScript engine chunk was not loaded after switching engines:\n${shikiResources.join('\n')}`,
      )
    }
    await waitForResponseBodies(responseBodies)
    if (requests.some((url) => wasmPayloadUrls.has(url))) {
      throw new Error(
        `Ordinary Shiki requested the official wasm-inlined payload: ${requests.filter((url) => wasmPayloadUrls.has(url)).join(', ')}`,
      )
    }
    assertNoBrowserErrors(
      'Interactive consumer',
      pageErrors,
      await page.evaluate(() => window.__tinyRobotConsumer.unhandledrejections),
    )

    const transformerContext = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 1,
    })
    const transformerPage = await transformerContext.newPage()
    const transformerErrors = []
    const transformerUnhandledRejections = []
    const transformerRecords = []
    const transformerBodies = []
    const transformerRequests = []
    transformerPage.on('pageerror', (error) => transformerErrors.push(error.message))
    transformerPage.on('request', (request) => transformerRequests.push(request.url()))
    transformerPage.on('response', (response) => {
      const record = {
        body: null,
        resourceType: response.request().resourceType(),
        status: response.status(),
        url: response.url(),
      }
      transformerRecords.push(record)
      if (record.resourceType === 'script' && record.status === 200) {
        transformerBodies.push(
          response
            .text()
            .then((body) => {
              record.body = body
            })
            .catch(() => undefined),
        )
      }
    })
    await transformerPage.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (value) => {
            window.__tinyRobotConsumer.copied = value
          },
        },
      })
      window.addEventListener('unhandledrejection', (event) =>
        window.__tinyRobotConsumer.unhandledrejections.push(String(event.reason?.message || event.reason)),
      )
    })
    await transformerPage.goto(`http://127.0.0.1:${port}/?mode=transformer`, { waitUntil: 'networkidle' })
    await transformerPage
      .locator('.tr-markdown__code-highlight--block .shiki')
      .waitFor({ state: 'visible', timeout: 15_000 })
    const transformerBlock = transformerPage.locator('.tr-markdown__code-block-wrap--full').first()
    const transformerLines = transformerBlock.locator('.shiki .line')
    const transformerLineClasses = await transformerLines.evaluateAll((lines) => lines.map((line) => line.className))
    const markerText = await transformerBlock.locator('.shiki').innerText()
    if (!transformerLineClasses[0]?.includes('highlighted')) {
      throw new Error(
        `Transformer Shiki output did not preserve [!code highlight] on line 1: ${transformerLineClasses.join(' | ')}`,
      )
    }
    if (!transformerLineClasses[1]?.includes('focused')) {
      throw new Error(
        `Transformer Shiki output did not preserve [!code focus] on line 2: ${transformerLineClasses.join(' | ')}`,
      )
    }
    if (!transformerLineClasses[2]?.includes('diff add')) {
      throw new Error(
        `Transformer Shiki output did not preserve [!code ++] on line 3: ${transformerLineClasses.join(' | ')}`,
      )
    }
    if (!transformerLineClasses[3]?.includes('diff remove')) {
      throw new Error(
        `Transformer Shiki output did not preserve [!code --] on line 4: ${transformerLineClasses.join(' | ')}`,
      )
    }
    if (markerText.includes('[!code')) {
      throw new Error(`Transformer Shiki output leaked notation markers: ${markerText}`)
    }
    await transformerBlock.getByRole('button', { name: 'Copy code' }).click()
    await transformerPage.waitForFunction(
      (expected) => window.__tinyRobotConsumer?.copied === expected,
      transformerSource,
    )
    await waitForResponseBodies(transformerBodies)
    const transformerWasmRecords = transformerRecords.filter(
      (record) => wasmPayloadUrls.has(record.url) && record.status === 200,
    )
    if (transformerWasmRecords.length !== wasmPayloadUrls.size) {
      throw new Error(
        `Transformer Shiki did not load every audited wasm-inlined payload: expected ${wasmPayloadUrls.size}, got ${transformerWasmRecords.length}`,
      )
    }
    transformerUnhandledRejections.push(
      ...(await transformerPage.evaluate(() => window.__tinyRobotConsumer.unhandledrejections)),
    )
    assertNoBrowserErrors('Transformer consumer', transformerErrors, transformerUnhandledRejections)
    if (transformerRequests.filter((url) => wasmPayloadUrls.has(url)).length !== wasmPayloadUrls.size) {
      throw new Error(
        `Transformer Shiki did not request every audited wasm-inlined payload: expected ${wasmPayloadUrls.size}`,
      )
    }
    await transformerContext.close()

    const runWasmFailureCase = async (failureMode) => {
      const failureContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
      await failureContext.route('**/*', async (route) => {
        if (wasmPayloadUrls.has(route.request().url())) {
          if (failureMode === '404') {
            await route.fulfill({
              status: 404,
              contentType: 'text/javascript',
              body: 'throw new Error("consumer test 404")',
            })
          } else {
            await route.abort('failed')
          }
          return
        }
        await route.continue()
      })
      const failurePage = await failureContext.newPage()
      const errors = []
      const unhandledRejections = []
      const failedRequests = []
      const failureResponses = []
      const requests = []
      failurePage.on('pageerror', (error) => errors.push(error.message))
      failurePage.on('request', (request) => requests.push(request.url()))
      failurePage.on('requestfailed', (request) => failedRequests.push(request.url()))
      failurePage.on('response', (response) =>
        failureResponses.push({ status: response.status(), url: response.url() }),
      )
      await failurePage.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (value) => {
              window.__tinyRobotConsumer.copied = value
            },
          },
        })
        window.addEventListener('unhandledrejection', (event) =>
          window.__tinyRobotConsumer.unhandledrejections.push(String(event.reason?.message || event.reason)),
        )
      })
      await failurePage.goto(`http://127.0.0.1:${port}/?mode=wasm-${failureMode}`, { waitUntil: 'networkidle' })
      const source = transformerSource
      const plainCode = failurePage.locator('.tr-markdown__code-plain code').first()
      await waitUntil(
        () =>
          failureResponses.some(({ status, url }) => status === 404 && wasmPayloadUrls.has(url)) ||
          failedRequests.some((url) => wasmPayloadUrls.has(url)),
        `WASM ${failureMode} runtime request failure`,
      )
      await plainCode.waitFor({ state: 'visible', timeout: 15_000 })
      if ((await plainCode.textContent()) !== source)
        throw new Error(`WASM ${failureMode} fallback changed the exact source text`)
      await failurePage
        .locator('.tr-markdown__code-block-wrap--full')
        .first()
        .getByRole('button', { name: 'Copy code' })
        .click()
      await failurePage.waitForFunction((expected) => window.__tinyRobotConsumer?.copied === expected, source)
      if (
        failureMode === '404' &&
        !failureResponses.some(({ status, url }) => status === 404 && wasmPayloadUrls.has(url))
      ) {
        throw new Error('WASM 404 case did not produce a response for the identified runtime module')
      }
      if (failureMode === 'abort' && !failedRequests.some((url) => wasmPayloadUrls.has(url))) {
        throw new Error('WASM abort case did not fail the identified runtime module request')
      }
      unhandledRejections.push(...(await failurePage.evaluate(() => window.__tinyRobotConsumer.unhandledrejections)))
      assertNoBrowserErrors(`WASM ${failureMode} consumer`, errors, unhandledRejections)
      if (!requests.some((url) => wasmPayloadUrls.has(url)))
        throw new Error(`WASM ${failureMode} case did not request an audited wasm-inlined payload`)
      await failureContext.close()
    }
    await runWasmFailureCase('404')
    await runWasmFailureCase('abort')

    const runCspCase = async (allowWasm) => {
      const cspContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
      const cspPage = await cspContext.newPage()
      const errors = []
      const unhandledRejections = []
      const requests = []
      cspPage.on('pageerror', (error) => errors.push(error.message))
      cspPage.on('request', (request) => requests.push(request.url()))
      await cspPage.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (value) => {
              window.__tinyRobotConsumer.copied = value
            },
          },
        })
        window.addEventListener('unhandledrejection', (event) =>
          window.__tinyRobotConsumer.unhandledrejections.push(String(event.reason?.message || event.reason)),
        )
      })
      const cspEntry = allowWasm ? 'index-csp-wasm.html' : 'index-csp.html'
      await cspPage.goto(`http://127.0.0.1:${port}/${cspEntry}?mode=${allowWasm ? 'csp-wasm' : 'csp'}`, {
        waitUntil: 'networkidle',
      })
      if (!requests.some((url) => /\/assets\/[^/]+\.js$/.test(url))) {
        throw new Error(
          `CSP ${allowWasm ? 'allow' : 'deny'} entry did not fetch its module script: ${requests.join(', ')}`,
        )
      }
      const block = cspPage.locator('.tr-markdown__code-block-wrap--full').first()
      if (allowWasm) {
        await block.locator('.shiki').waitFor({ state: 'visible', timeout: 15_000 })
        await block.locator('.shiki .line.diff.add').first().waitFor({ state: 'visible', timeout: 15_000 })
      } else {
        const plainCode = block.locator('.tr-markdown__code-plain code')
        await plainCode.waitFor({ state: 'visible', timeout: 15_000 })
        if ((await plainCode.textContent()) !== transformerSource)
          throw new Error('CSP fallback changed the exact source text')
        await cspPage.waitForFunction(
          () =>
            window.__tinyRobotConsumer?.securitypolicyviolations?.some(
              ({ blockedURI, effectiveDirective, violatedDirective }) =>
                blockedURI === 'wasm-eval' && /script-src/.test(`${effectiveDirective} ${violatedDirective}`),
            ),
          null,
          { timeout: 15_000 },
        )
        const violations = await cspPage.evaluate(() => window.__tinyRobotConsumer.securitypolicyviolations)
        if (
          !violations.some(
            ({ blockedURI, effectiveDirective, violatedDirective }) =>
              blockedURI === 'wasm-eval' && /script-src/.test(`${effectiveDirective} ${violatedDirective}`),
          )
        ) {
          throw new Error(
            `CSP case did not report blockedURI=wasm-eval under script-src: ${JSON.stringify(violations)}`,
          )
        }
        await block.getByRole('button', { name: 'Copy code' }).click()
        await cspPage.waitForFunction((expected) => window.__tinyRobotConsumer?.copied === expected, transformerSource)
      }
      unhandledRejections.push(...(await cspPage.evaluate(() => window.__tinyRobotConsumer.unhandledrejections)))
      assertNoBrowserErrors(`CSP ${allowWasm ? 'allow' : 'deny'} consumer`, errors, unhandledRejections)
      await cspContext.close()
    }
    await runCspCase(false)
    await runCspCase(true)

    const ordinaryStats = getLoadedChunkStats(responseRecords, ordinaryChunkUrls)
    const ordinaryGlueStats = getLoadedChunkStats(responseRecords, onigurumaGlueUrls)
    const transformerStats = getLoadedChunkStats(transformerRecords, wasmPayloadUrls)
    const coldTransformerPayloadUrls = new Set(
      transformerRecords.filter((record) => wasmPayloadUrls.has(record.url)).map((record) => record.url),
    )
    outcome = 'passed'
    console.log(`Packed Markdown consumer passed on Vue ${consumerVueVersion}.`)
    console.log(
      `Audited Shiki chunks: JavaScript=${javaScriptEngineChunks.join(', ')}; Oniguruma=${onigurumaEngineChunks.join(', ')}; wasm-inlined=${onigurumaWasmChunks.join(', ')}.`,
    )
    console.log(
      `Ordinary Shiki runtime cost: ${ordinaryStats.map(({ url, rawBytes, gzipBytes }) => `${basename(url)} raw=${rawBytes}B gzip=${gzipBytes}B`).join(', ') || 'none'}.`,
    )
    console.log(
      `Ordinary shared Oniguruma glue cost: ${ordinaryGlueStats.map(({ url, rawBytes, gzipBytes }) => `${basename(url)} raw=${rawBytes}B gzip=${gzipBytes}B`).join(', ') || 'none'}; wasm-inlined payload requests=0.`,
    )
    console.log(
      `Cold transformer wasm payload requests: ${coldTransformerPayloadUrls.size} unique file(s) (${transformerStats.map(({ url, rawBytes, gzipBytes }) => `${basename(url)} raw=${rawBytes}B gzip=${gzipBytes}B`).join(', ') || 'none'}); gzip covers the wasm-inlined payload only.`,
    )
  } catch (error) {
    failureError = error
    throw error
  } finally {
    evidenceResult = await preserveEvidence({
      enabled: Boolean(evidenceDirectory),
      evidenceDirectory,
      repo,
      staging,
      packDir,
      svgArchive,
      componentArchive,
      svgManifest,
      componentManifest,
      outcome,
      error: failureError,
      browser,
      consumerVueVersion,
      pnpmVersion,
    })
    let cleanupError
    try {
      if (browser) await browser.close()
    } catch (error) {
      cleanupError = error
    } finally {
      try {
        if (preview) await new Promise((resolve) => preview.httpServer.close(resolve))
      } catch (error) {
        cleanupError ||= error
      } finally {
        try {
          rmSync(staging, { recursive: true, force: true })
          rmSync(packDir, { recursive: true, force: true })
        } catch (error) {
          cleanupError ||= error
        }
      }
    }
    if (failureError && evidenceResult?.error) {
      console.error(`[tiny-robot] evidence preservation failed: ${evidenceResult.error.message}`)
    }
    if (!failureError && (evidenceResult?.error || cleanupError)) throw evidenceResult?.error || cleanupError
  }
}

await smoke()
