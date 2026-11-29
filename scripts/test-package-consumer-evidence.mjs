import { createRequire } from 'node:module'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, relative, resolve, sep, basename } from 'node:path'
import { execFileSync } from 'node:child_process'

const run = (command, args, cwd) => {
  return execFileSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: 10 * 1024 * 1024,
  })
}

const capture = (command, args, cwd) => {
  try {
    return { ok: true, stdout: run(command, args, cwd), stderr: '' }
  } catch (error) {
    return {
      ok: false,
      stdout: String(error.stdout || ''),
      stderr: String(error.stderr || ''),
      error: String(error.message || error),
    }
  }
}

const sha256 = (filePath) => {
  const hash = createHash('sha256')
  hash.update(readFileSync(filePath))
  return hash.digest('hex')
}

const integrity = (filePath) => {
  const hash = createHash('sha512')
  hash.update(readFileSync(filePath))
  return `sha512-${hash.digest('base64')}`
}

const writeJson = (filePath, value) => {
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`)
}

const readManifest = (manifestPath) => {
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch {
    return null
  }
}

const findPackageRoot = (entryPath, packageName) => {
  const resolved = resolve(entryPath)
  let current
  try {
    current = statSync(resolved).isDirectory() ? resolved : dirname(resolved)
  } catch {
    current = dirname(resolved)
  }
  while (current !== dirname(current)) {
    const manifestPath = join(current, 'package.json')
    const manifest = readManifest(manifestPath)
    if (manifest?.name === packageName) return current
    current = dirname(current)
  }
  return null
}

const packageRootFromMetadata = (baseRoot, name) => {
  if (!baseRoot) return null
  const manifestPaths = [
    join(dirname(baseRoot), name, 'package.json'),
    join(baseRoot, 'node_modules', name, 'package.json'),
  ]
  for (const manifestPath of manifestPaths) {
    if (!existsSync(manifestPath)) continue
    try {
      return dirname(realpathSync(manifestPath))
    } catch {
      return dirname(manifestPath)
    }
  }
  return null
}

const packageRecord = ({ name, root, requested, entryResolved = false }) => {
  const manifestPath = root ? join(root, 'package.json') : null
  const manifest = manifestPath ? readManifest(manifestPath) : null
  return {
    name,
    requested: requested ?? null,
    version: manifest?.version ?? null,
    license: manifest?.license ?? 'unknown',
    packagePath: root ? relativeEvidencePath(root) : null,
    manifestPath: manifestPath ? relativeEvidencePath(manifestPath) : null,
    resolved: Boolean(manifest),
    metadataResolved: Boolean(manifest),
    entryResolved,
  }
}

let evidenceRunDirectory
let evidencePathBase
const relativeEvidencePath = (filePath) => {
  if (!evidencePathBase || !filePath) return null
  let resolvedPath
  try {
    resolvedPath = realpathSync(filePath)
  } catch {
    resolvedPath = resolve(filePath)
  }
  const relativePath = relative(evidencePathBase, resolvedPath)
  if (relativePath && !relativePath.startsWith(`..${sep}`) && relativePath !== '..') {
    return `consumer/${relativePath.split(sep).join('/')}`
  }
  return basename(resolvedPath)
}

const findTextFile = (directory, pattern) => {
  if (!existsSync(directory)) return null
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const filePath = join(directory, entry.name)
    if (entry.isDirectory()) {
      const result = findTextFile(filePath, pattern)
      if (result) return result
    } else if (entry.isFile() && entry.name.endsWith('.mjs')) {
      const source = readFileSync(filePath, 'utf8')
      if (pattern.test(source)) return filePath
    }
  }
  return null
}

const copyEvidenceFile = (sourcePath, targetPath) => {
  if (sourcePath && existsSync(sourcePath)) {
    mkdirSync(dirname(targetPath), { recursive: true })
    copyFileSync(sourcePath, targetPath)
    return true
  }
  return false
}

const copyScrubbedEvidenceFile = (sourcePath, targetPath, scrub) => {
  if (sourcePath && existsSync(sourcePath)) {
    mkdirSync(dirname(targetPath), { recursive: true })
    writeFileSync(targetPath, scrub(readFileSync(sourcePath, 'utf8')))
    return true
  }
  return false
}

const sanitizeRegistry = (value) => {
  try {
    const url = new URL(value.trim())
    return `${url.protocol}//${url.host}`
  } catch {
    return 'unknown'
  }
}

const scrubDiagnostic = (value, paths = []) => {
  let result = String(value ?? '')
  for (const [pathValue, label] of [...paths].sort((a, b) => b[0].length - a[0].length)) {
    if (pathValue) result = result.split(pathValue).join(label)
  }
  return result
}

const pathVariants = (value) => {
  if (!value) return []
  const variants = new Set([value, resolve(value)])
  try {
    variants.add(realpathSync(value))
  } catch {
    // The temporary directory may already have been removed.
  }
  return [...variants].sort((a, b) => b.length - a.length)
}

const preserveEvidence = async ({
  enabled,
  evidenceDirectory,
  repo,
  staging,
  packDir,
  svgArchive,
  componentArchive,
  svgManifest,
  componentManifest,
  outcome,
  error,
  browser,
  consumerVueVersion,
  pnpmVersion,
}) => {
  if (!enabled) return { error: null }
  try {
    const root = resolve(evidenceDirectory)
    mkdirSync(root, { recursive: true })
    evidenceRunDirectory = join(root, `run-${Date.now()}-${process.pid}`)
    mkdirSync(evidenceRunDirectory, { recursive: true })
    evidencePathBase = realpathSync(staging)
    const scrub = (value) =>
      scrubDiagnostic(value, [
        ...pathVariants(repo).map((pathValue) => [pathValue, '<workspace>']),
        ...pathVariants(staging).map((pathValue) => [pathValue, '<consumer>']),
        ...pathVariants(packDir).map((pathValue) => [pathValue, '<pack>']),
        ...pathVariants(process.env.HOME).map((pathValue) => [pathValue, '<home>']),
      ])

    const sourceManifestPaths = {
      components: join(repo, 'packages/components/package.json'),
      svgs: join(repo, 'packages/svgs/package.json'),
    }
    const consumerRequire =
      staging && existsSync(join(staging, 'package.json')) ? createRequire(join(staging, 'package.json')) : null
    const componentPackagePath = staging ? join(staging, 'node_modules/@opentiny/tiny-robot/package.json') : null
    const componentRequire =
      componentPackagePath && existsSync(componentPackagePath)
        ? createRequire(realpathSync(componentPackagePath))
        : null
    const validationErrors = []
    const selectedNames = [
      'katex',
      'mermaid',
      'markdown-it-footnote',
      'highlight.js',
      'shiki',
      '@shikijs/langs',
      '@shikijs/themes',
      '@shikijs/transformers',
      'unicode-segmenter',
      'jsonrepair',
    ]
    const resolveRecord = (name, resolver, requested, metadataBaseRoot) => {
      let entryPath
      try {
        entryPath = resolver.resolve(name)
        const root = findPackageRoot(entryPath, name)
        return packageRecord({ name, root, requested, entryResolved: true })
      } catch (resolveError) {
        const metadataRoot = packageRootFromMetadata(metadataBaseRoot, name)
        if (metadataRoot) return packageRecord({ name, root: metadataRoot, requested, entryResolved: false })
        return {
          ...packageRecord({ name, requested }),
          error: scrub(resolveError.message || resolveError),
        }
      }
    }
    const selectedPackages = componentRequire ? selectedNames.map((name) => resolveRecord(name, componentRequire)) : []
    if (!componentRequire) validationErrors.push('installed TinyRobot package was not found')
    for (const selected of selectedPackages) {
      if (!selected.metadataResolved)
        validationErrors.push(`required runtime package metadata did not resolve: ${selected.name}`)
    }
    const mermaidPackage = selectedPackages.find((item) => item.name === 'mermaid' && item.resolved)
    let mermaidResolution = null
    if (mermaidPackage?.resolved) {
      const mermaidRoot = findPackageRoot(componentRequire.resolve('mermaid'), 'mermaid')
      const mermaidManifest = readManifest(join(mermaidRoot, 'package.json'))
      const mermaidRequire = createRequire(join(mermaidRoot, 'package.json'))
      const nestedKatex = resolveRecord('katex', mermaidRequire, mermaidManifest?.dependencies?.katex, mermaidRoot)
      const coreChunk = findTextFile(join(mermaidRoot, 'dist/chunks/mermaid.core'), /await import\(["']katex["']\)/)
      const bundledKatexChunk = findTextFile(
        join(mermaidRoot, 'dist/chunks/mermaid.esm'),
        /import\(["']\.\/katex-[^"']+\.mjs["']\)/,
      )
      mermaidResolution = {
        version: mermaidManifest?.version ?? null,
        exportsDotImport: mermaidManifest?.exports?.['.']?.import ?? null,
        entryPath: relativeEvidencePath(componentRequire.resolve('mermaid')),
        packagePath: relativeEvidencePath(mermaidRoot),
        declaredKatexRange: mermaidManifest?.dependencies?.katex ?? null,
        nestedKatex,
        coreExternalImport: coreChunk ? 'katex' : null,
        coreChunkPath: coreChunk ? relative(mermaidRoot, coreChunk).split(sep).join('/') : null,
        bundledEsmKatexImporterPath: bundledKatexChunk
          ? relative(mermaidRoot, bundledKatexChunk).split(sep).join('/')
          : null,
      }
      const mermaidDependencyRecords = Object.entries(mermaidManifest?.dependencies || {}).map(([name, range]) =>
        resolveRecord(name, mermaidRequire, range, mermaidRoot),
      )
      selectedPackages.push(...mermaidDependencyRecords)
      if (!mermaidResolution.coreChunkPath) validationErrors.push('Mermaid core KaTeX external import was not found')
    } else {
      validationErrors.push('Mermaid runtime package did not resolve')
    }

    const sourcePeers = readManifest(sourceManifestPaths.components)?.peerDependencies || {}
    const peers = consumerRequire
      ? ['dompurify', 'markdown-it', 'vue'].map((name) => resolveRecord(name, consumerRequire, sourcePeers[name]))
      : []
    selectedPackages.push(...peers)
    const graphDepth = 1
    const listResult = staging
      ? capture('pnpm', ['list', '--json', '--depth', String(graphDepth)], staging)
      : { ok: false, stdout: '', stderr: '', error: 'consumer staging was not created' }
    if (listResult.stdout) {
      try {
        const graph = JSON.parse(scrub(listResult.stdout))
        writeJson(join(evidenceRunDirectory, 'graph.json'), {
          depth: graphDepth,
          truncated: true,
          source: 'pnpm list --json --depth 1',
          packages: graph,
        })
      } catch (graphError) {
        writeFileSync(
          join(evidenceRunDirectory, 'pnpm-list.error.txt'),
          `${scrub(graphError.message)}\n${scrub(listResult.stdout)}`,
        )
        validationErrors.push(`pnpm list returned invalid JSON: ${scrub(graphError.message)}`)
      }
    }
    if (!listResult.ok) {
      writeFileSync(
        join(evidenceRunDirectory, 'pnpm-list.error.txt'),
        `${scrub(listResult.error)}\n${scrub(listResult.stderr)}`,
      )
      validationErrors.push(`pnpm list failed: ${scrub(listResult.error)}`)
    }
    const localSpecs = [svgArchive, componentArchive]
      .filter(Boolean)
      .map((archive) => [basename(archive), `../tarballs/${basename(archive)}`])
    const rewriteLocalSpecs = (value) => {
      let result = value
      for (const [archiveName, relativeSpec] of localSpecs) {
        result = result.split(`file:${archiveName}`).join(`file:${relativeSpec}`)
        result = result.split(`${packDir}/${archiveName}`).join(`../tarballs/${archiveName}`)
      }
      return result
    }
    const consumerManifestPath = join(staging, 'package.json')
    if (existsSync(consumerManifestPath)) {
      mkdirSync(join(evidenceRunDirectory, 'consumer'), { recursive: true })
      writeFileSync(
        join(evidenceRunDirectory, 'consumer', 'package.json'),
        rewriteLocalSpecs(readFileSync(consumerManifestPath, 'utf8')),
      )
    }
    const lockfile = join(staging, 'pnpm-lock.yaml')
    if (existsSync(lockfile)) {
      const replayLock = rewriteLocalSpecs(
        readFileSync(lockfile, 'utf8').split(staging).join('../consumer').split(packDir).join('../tarballs'),
      )
      writeFileSync(join(evidenceRunDirectory, 'consumer', 'pnpm-lock.yaml'), replayLock)
    }
    copyScrubbedEvidenceFile(
      join(staging, 'tiny-robot-module-audit.json'),
      join(evidenceRunDirectory, 'tiny-robot-module-audit.json'),
      scrub,
    )

    const tarballs = [svgArchive, componentArchive]
      .filter((archive) => archive && existsSync(archive))
      .map((archive) => {
        const target = join(evidenceRunDirectory, 'tarballs', basename(archive))
        copyEvidenceFile(archive, target)
        return {
          file: `tarballs/${basename(archive)}`,
          bytes: readFileSync(archive).byteLength,
          sha256: sha256(archive),
          integrity: integrity(archive),
        }
      })
    const manifests = {
      source: Object.fromEntries(
        Object.entries(sourceManifestPaths).map(([name, filePath]) => [
          name,
          { manifest: readManifest(filePath), sha256: sha256(filePath) },
        ]),
      ),
      packed: { components: componentManifest ?? null, svgs: svgManifest ?? null },
    }
    writeJson(join(evidenceRunDirectory, 'source-manifests.json'), manifests.source)
    writeJson(join(evidenceRunDirectory, 'packed-manifests.json'), manifests.packed)

    const gitSha = capture('git', ['rev-parse', 'HEAD'], repo)
    const gitStatus = capture('git', ['status', '--porcelain'], repo)
    const pnpm = capture('pnpm', ['--version'], repo)
    const registry = capture('pnpm', ['config', 'get', 'registry'], repo)
    let browserVersion = null
    try {
      browserVersion = browser ? await browser.version() : null
    } catch (browserError) {
      browserVersion = `error: ${scrub(browserError.message || browserError)}`
    }
    const evidenceError = validationErrors.length ? new Error(validationErrors.join('; ')) : null
    writeJson(join(evidenceRunDirectory, 'evidence.json'), {
      outcome: evidenceError ? 'evidence-failed' : outcome,
      evidenceError: evidenceError ? scrub(evidenceError.message) : null,
      error: error ? { name: error.name, message: scrub(error.message), stack: scrub(error.stack) } : null,
      git: {
        sha: gitSha.stdout.trim() || null,
        dirty: Boolean(gitStatus.stdout.trim()),
      },
      toolchain: {
        node: process.version,
        pnpm: pnpm.stdout.trim() || null,
        registryOrigin: sanitizeRegistry(registry.stdout),
        playwrightPackage:
          readManifest(join(repo, 'packages/test/node_modules/@playwright/test/package.json'))?.version ?? null,
        browserVersion,
        browserChannel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || (process.env.CI ? null : 'chrome'),
      },
      consumer: {
        vueRequested: consumerVueVersion,
        peers,
      },
      tarballs,
      resolution: { mermaid: mermaidResolution },
      licenses: [...new Map(selectedPackages.map((item) => [`${item.name}:${item.packagePath}`, item])).values()],
    })
    return { error: evidenceError, directory: evidenceRunDirectory }
  } catch (evidenceError) {
    return { error: evidenceError }
  }
}

export { preserveEvidence }
