import { expect, test } from '@playwright/experimental-ct-vue'
import ShikiEngineSpike from '../../../components/phase4-highlight-spike/ShikiEngineSpike.story.vue'

test.describe('Shiki engine WebKit spike', () => {
  test('compares official notation transformers with JS and Oniguruma engines', async ({
    mount,
    page,
    browserName,
  }) => {
    const requested = new Set<string>()
    page.on('response', (response) => {
      if (/wasm|shiki|onig/i.test(response.url())) requested.add(response.url())
    })
    const component = await mount(ShikiEngineSpike)
    const result = component.getByTestId('shiki-engine-results')
    await expect(result).not.toHaveText('{}', { timeout: 30_000 })
    const resultText = await result.textContent()
    expect(resultText).not.toBeNull()
    const parsed = JSON.parse(resultText!) as {
      elapsedMs: number
      wasmEngineReady: boolean
    }
    expect(parsed.wasmEngineReady).toBe(true)
    expect(await component.getByTestId('shiki-source').inputValue()).toBe(
      `const highlighted = true // [!code highlight]
const focused = true // [!code focus]
const added = true // [!code ++]
const removed = true // [!code --]
const literal = '// [!code ++]'`,
    )
    const readLines = (testId: string) =>
      component
        .getByTestId(testId)
        .locator('.line')
        .evaluateAll((lines) => lines.map((line) => ({ text: line.textContent, className: line.className })))
    const [jsLines, wasmLines] = await Promise.all([readLines('shiki-js'), readLines('shiki-wasm')])
    expect(wasmLines.map((line) => line.text)).toEqual([
      'const highlighted = true',
      'const focused = true',
      'const added = true',
      'const removed = true',
      "const literal = '//'",
    ])
    expect(wasmLines.map((line) => line.className)).toEqual([
      'line highlighted',
      'line focused',
      'line diff add',
      'line diff remove',
      'line diff add',
    ])
    const readPlainLines = (testId: string) =>
      component
        .getByTestId(testId)
        .locator('.line')
        .evaluateAll((lines) => lines.map((line) => ({ text: line.textContent, className: line.className })))
    const [jsPlainLines, wasmPlainLines] = await Promise.all([
      readPlainLines('shiki-js-plain'),
      readPlainLines('shiki-wasm-plain'),
    ])
    expect(jsPlainLines.at(-1)?.text).toBe("const literal = '// [!code ++]'")
    expect(wasmPlainLines.at(-1)?.text).toBe("const literal = '// [!code ++]'")
    if (browserName === 'webkit') {
      expect(jsLines.map((line) => line.text)).toEqual([
        'const highlighted = true // [!code highlight]',
        'const focused = true // [!code focus]',
        'const added = true // [!code ++]',
        'const removed = true // [!code --]',
        "const literal = '//'",
      ])
      expect(jsLines.map((line) => line.className)).toEqual(['line', 'line', 'line', 'line', 'line diff add'])
    } else {
      expect(jsLines.map((line) => line.text)).toEqual(wasmLines.map((line) => line.text))
      expect(jsLines.map((line) => line.className)).toEqual(wasmLines.map((line) => line.className))
    }
    console.log(
      'SHIKI_ENGINE_SPIKE_RESULT',
      JSON.stringify({ browserName, parsed, jsLines, wasmLines, requested: [...requested] }),
    )
  })
})
