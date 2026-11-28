<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { RegexEngine } from 'shiki/core'
import * as shiki from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { createOnigurumaEngine } from 'shiki/engine/oniguruma'
import wasm from 'shiki/wasm'
import typescript from '@shikijs/langs/typescript'
import githubLight from '@shikijs/themes/github-light'
import { transformerNotationDiff, transformerNotationFocus, transformerNotationHighlight } from '@shikijs/transformers'

const source = `const highlighted = true // [!code highlight]
const focused = true // [!code focus]
const added = true // [!code ++]
const removed = true // [!code --]
const literal = '// [!code ++]'`

const jsHtml = ref('')
const wasmHtml = ref('')
const jsPlainHtml = ref('')
const wasmPlainHtml = ref('')
const results = ref<Record<string, unknown>>({})

const renderWith = async (engine: () => Promise<RegexEngine>, withTransformers = true) => {
  const highlighter = shiki.createdBundledHighlighter({
    langs: { typescript: () => Promise.resolve(typescript) },
    themes: { 'github-light': () => Promise.resolve(githubLight) },
    engine,
  })
  const { codeToHtml } = shiki.createSingletonShorthands(highlighter)
  return codeToHtml(source, {
    lang: 'typescript',
    theme: 'github-light',
    ...(withTransformers
      ? {
          transformers: [
            transformerNotationDiff({ matchAlgorithm: 'v3' }),
            transformerNotationHighlight({ matchAlgorithm: 'v3' }),
            transformerNotationFocus({ matchAlgorithm: 'v3' }),
          ],
        }
      : {}),
  })
}

onMounted(async () => {
  const startedAt = performance.now()
  const [jsResult, wasmResult, jsPlainResult, wasmPlainResult] = await Promise.all([
    renderWith(async () => createJavaScriptRegexEngine({ target: 'ES2018' })),
    renderWith(async () => createOnigurumaEngine(wasm)),
    renderWith(async () => createJavaScriptRegexEngine({ target: 'ES2018' }), false),
    renderWith(async () => createOnigurumaEngine(wasm), false),
  ])
  jsHtml.value = jsResult
  wasmHtml.value = wasmResult
  jsPlainHtml.value = jsPlainResult
  wasmPlainHtml.value = wasmPlainResult
  results.value = {
    elapsedMs: Math.round(performance.now() - startedAt),
    wasmEngineReady: true,
  }
})
</script>

<template>
  <section data-testid="shiki-engine-spike">
    <pre data-testid="shiki-engine-results">{{ JSON.stringify(results) }}</pre>
    <textarea data-testid="shiki-source" :value="source" readonly />
    <div data-testid="shiki-js" v-html="jsHtml" />
    <div data-testid="shiki-wasm" v-html="wasmHtml" />
    <div data-testid="shiki-js-plain" v-html="jsPlainHtml" />
    <div data-testid="shiki-wasm-plain" v-html="wasmPlainHtml" />
  </section>
</template>
