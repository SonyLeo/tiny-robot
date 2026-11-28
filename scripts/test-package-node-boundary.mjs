import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'

const scriptDir = resolve(fileURLToPath(new URL('.', import.meta.url)))
const repo = resolve(scriptDir, '..')
const pnpmVersion = '9.15.0'
const mode = process.env.TINY_ROBOT_NODE_BOUNDARY_MODE || 'diagnostic'
const consumerVueVersion = process.env.TINY_ROBOT_CONSUMER_VUE_VERSION || '3.5.46'
const probeTimeoutMs = Number(process.env.TINY_ROBOT_NODE_BOUNDARY_TIMEOUT_MS || 120_000)

if (!['diagnostic', 'gate'].includes(mode)) {
  throw new Error(`TINY_ROBOT_NODE_BOUNDARY_MODE must be diagnostic or gate, received ${mode}`)
}

const run = (command, args, cwd, options = {}) => {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: options.env || process.env,
    maxBuffer: 10 * 1024 * 1024,
    stdio: options.stdio || 'pipe',
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    const output = [result.stdout, result.stderr].filter(Boolean).join('\n').trim()
    throw new Error(`${command} ${args.join(' ')} exited with ${result.status}${output ? `\n${output}` : ''}`)
  }
  return result.stdout || ''
}

const pack = (workspace, packDir) => {
  const manifest = JSON.parse(readFileSync(join(repo, workspace, 'package.json'), 'utf8'))
  const distEntry = manifest.module || manifest.main
  if (!distEntry || !existsSync(join(repo, workspace, distEntry))) {
    throw new Error(
      `${manifest.name} has no existing built entry at ${distEntry || '<missing module/main>'}; build the package before running this boundary check`,
    )
  }
  run('pnpm', ['-C', workspace, 'pack', '--pack-destination', packDir], repo, { stdio: 'inherit' })
  return join(packDir, `${manifest.name.replace(/^@/, '').replace('/', '-')}-${manifest.version}.tgz`)
}

const readPackedManifest = (archive) => {
  return JSON.parse(run('tar', ['-xOzf', archive, 'package/package.json'], repo))
}

const probeSource = ({ componentPackageName, svgPackageName }) => `
const browserGlobals = ['window', 'document', 'navigator', 'HTMLElement']
const result = {
  browserGlobalsObservedAtImport: Object.fromEntries(browserGlobals.map((name) => [name, typeof globalThis[name] !== 'undefined'])),
  svgImport: null,
  componentImport: null,
  ssr: null,
}

const tryImport = async (packageName) => {
  try {
    const module = await import(packageName)
    return { ok: true, exports: Object.keys(module).slice(0, 12) }
  } catch (error) {
    return { ok: false, error: { code: error?.code || error?.name || 'Error', message: String(error?.message || error).split('\\n')[0] } }
  }
}

result.svgImport = await tryImport(${JSON.stringify(svgPackageName)})
result.componentImport = await tryImport(${JSON.stringify(componentPackageName)})

if (result.componentImport.ok) {
  try {
    const { createSSRApp, h } = await import('vue')
    const { renderToString } = await import('@vue/server-renderer')
    const componentModule = await import(${JSON.stringify(componentPackageName)})
    const TrMarkdown = componentModule.TrMarkdown
    if (!TrMarkdown) throw new Error('The component package did not export TrMarkdown')
    const app = createSSRApp({
      render: () => h(TrMarkdown, { content: '# Node SSR smoke\\n\\nRendered without a browser.' }),
    })
    const html = await renderToString(app)
    result.ssr = { ok: true, containsExpectedText: html.includes('Node SSR smoke') }
    if (!result.ssr.containsExpectedText) throw new Error('SSR output did not contain the smoke content')
  } catch (error) {
    result.ssr = { ok: false, error: { code: error?.code || error?.name || 'Error', message: String(error?.message || error).split('\\n')[0] } }
  }
} else {
  result.ssr = { ok: false, skipped: true, reason: 'component-import-failed' }
}

console.log(JSON.stringify(result))
if (!result.componentImport.ok) process.exitCode = 20
else if (!result.ssr?.ok) process.exitCode = 21
`

const runProbe = (staging, componentPackageName, svgPackageName) => {
  const probePath = join(staging, 'node-boundary-probe.mjs')
  writeFileSync(probePath, probeSource({ componentPackageName, svgPackageName }))
  const result = spawnSync(process.execPath, [probePath], {
    cwd: staging,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    timeout: probeTimeoutMs,
  })
  if (result.error) {
    throw new Error(
      `Node boundary probe could not complete${result.error.code === 'ETIMEDOUT' ? ` within ${probeTimeoutMs}ms` : ''}: ${result.error.code || result.error.message}`,
    )
  }
  if (result.signal || result.status === null) {
    throw new Error(`Node boundary probe terminated unexpectedly${result.signal ? ` by ${result.signal}` : ''}`)
  }
  let payload
  try {
    payload = JSON.parse(result.stdout.trim())
  } catch {
    throw new Error(
      `Node boundary probe did not return JSON (exit ${result.status})${result.stderr ? `\n${result.stderr.trim()}` : ''}`,
    )
  }
  return { ...payload, exitCode: result.status, signal: result.signal }
}

const printImportResult = (label, value) => {
  if (value?.ok) console.log(`${label}: pass (exports: ${(value.exports || []).join(', ') || 'none'})`)
  else
    console.log(
      `${label}: ${value?.skipped ? `skipped (${value.reason})` : `diagnostic failure [${value?.error?.code}]: ${value?.error?.message}`}`,
    )
}

const smoke = () => {
  if (run('pnpm', ['--version'], repo).trim() !== pnpmVersion) {
    throw new Error(`This boundary check requires pnpm ${pnpmVersion}`)
  }

  const staging = mkdtempSync(join(tmpdir(), 'tiny-robot-markdown-node-boundary-'))
  const packDir = mkdtempSync(join(tmpdir(), 'tiny-robot-markdown-node-pack-'))
  try {
    const svgArchive = pack('packages/svgs', packDir)
    const componentArchive = pack('packages/components', packDir)
    const svgManifest = readPackedManifest(svgArchive)
    const componentManifest = readPackedManifest(componentArchive)
    const svgEntry = svgManifest.exports || svgManifest.main || svgManifest.module
    if (!svgManifest.module || svgManifest.main || svgManifest.exports) {
      console.log('SVG manifest entry metadata: explicit main/exports present or module-only metadata changed')
    } else {
      console.log(
        `SVG manifest entry metadata: module-only (${svgManifest.module}); raw Node package import is expected to fail`,
      )
    }

    const workspaceRefs = JSON.stringify(componentManifest).match(/workspace:/g) || []
    if (workspaceRefs.length > 0) throw new Error('Packed component manifest still contains workspace: references')
    if (componentManifest.dependencies?.[svgManifest.name] !== svgManifest.version) {
      throw new Error('Packed component manifest did not rewrite the SVG workspace dependency to its package version')
    }
    if (typeof svgEntry !== 'string' || !existsSync(join(repo, 'packages/svgs', svgEntry))) {
      throw new Error('Packed SVG manifest does not point to the built SVG entry')
    }

    const svgFile = basename(svgArchive)
    const componentFile = basename(componentArchive)
    copyFileSync(svgArchive, join(staging, svgFile))
    copyFileSync(componentArchive, join(staging, componentFile))
    writeFileSync(
      join(staging, 'package.json'),
      `${JSON.stringify(
        {
          name: 'tiny-robot-markdown-node-boundary',
          private: true,
          type: 'module',
          dependencies: {
            [componentManifest.name]: `file:${componentFile}`,
            [svgManifest.name]: `file:${svgFile}`,
            '@vue/server-renderer': consumerVueVersion,
            dompurify: '3.4.18',
            'markdown-it': '14.3.3',
            vue: consumerVueVersion,
          },
          pnpm: { overrides: { [svgManifest.name]: `file:${svgFile}` } },
          packageManager: `pnpm@${pnpmVersion}`,
        },
        null,
        2,
      )}\n`,
    )

    run('pnpm', ['install', '--strict-peer-dependencies', '--ignore-scripts', '--reporter=append-only'], staging, {
      stdio: 'inherit',
    })
    const probe = runProbe(staging, componentManifest.name, svgManifest.name)
    console.log(`Node probe browser globals observed: ${JSON.stringify(probe.browserGlobalsObservedAtImport)}`)
    printImportResult('SVG package import', probe.svgImport)
    printImportResult('Component package import', probe.componentImport)
    if (probe.ssr?.ok)
      console.log(`Vue server-renderer smoke: pass (contains expected text: ${probe.ssr.containsExpectedText})`)
    else if (probe.ssr?.skipped) console.log(`Vue server-renderer smoke: skipped (${probe.ssr.reason})`)
    else
      console.log(
        `Vue server-renderer smoke: diagnostic failure [${probe.ssr?.error?.code}]: ${probe.ssr?.error?.message}`,
      )
    console.log(`Node probe child exit code: ${probe.exitCode}`)

    const svgModuleOnly = Boolean(svgManifest.module && !svgManifest.main && !svgManifest.exports)
    const isExpectedSvgModuleOnlyFailure =
      svgModuleOnly &&
      probe.svgImport?.error?.code === 'ERR_MODULE_NOT_FOUND' &&
      probe.svgImport.error.message.includes('/index.js') &&
      probe.componentImport?.error?.code === 'ERR_MODULE_NOT_FOUND' &&
      probe.componentImport.error.message.includes(svgManifest.name) &&
      probe.componentImport.error.message.includes('/index.js') &&
      probe.exitCode === 20

    if (isExpectedSvgModuleOnlyFailure) {
      if (mode === 'gate') {
        throw new Error(
          'Node boundary gate failed: the SVG package has module-only metadata, so its Node package import and the component import chain cannot be resolved',
        )
      }
      console.log(
        'Node/SSR boundary result: recognized module-only SVG entry limitation; diagnostic only, current package is client-only and SSR is not supported',
      )
      return
    }

    if (!probe.svgImport?.ok) {
      throw new Error(
        `Node boundary diagnostic failed: SVG package import was not a recognized module-only limitation [${probe.svgImport?.error?.code}]: ${probe.svgImport?.error?.message}`,
      )
    }
    if (!probe.componentImport?.ok) {
      throw new Error(
        `Node boundary diagnostic failed: component package import failed [${probe.componentImport?.error?.code}]: ${probe.componentImport?.error?.message}`,
      )
    }
    if (!probe.ssr?.ok) {
      throw new Error(
        `Node boundary diagnostic failed: Vue server-renderer smoke failed [${probe.ssr?.error?.code}]: ${probe.ssr?.error?.message}`,
      )
    }
    if (probe.exitCode !== 0) {
      throw new Error(`Node boundary diagnostic failed: probe exited unexpectedly with code ${probe.exitCode}`)
    }
    if (mode === 'gate' && !probe.svgImport?.ok) {
      throw new Error('Node boundary gate failed: SVG package import did not pass')
    }
    if (mode === 'gate' && !probe.componentImport?.ok) {
      throw new Error(
        'Node boundary gate failed: the component package could not be imported from the installed tarballs',
      )
    }
    if (mode === 'gate' && !probe.ssr?.ok) {
      throw new Error('Node boundary gate failed: Vue server-renderer smoke did not pass')
    }
    console.log(
      'Node/SSR boundary result: package imports and minimal Vue SSR smoke passed; this does not establish full SSR or hydration support',
    )
  } finally {
    rmSync(staging, { recursive: true, force: true })
    rmSync(packDir, { recursive: true, force: true })
  }
}

smoke()
