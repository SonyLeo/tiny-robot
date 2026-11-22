import { describe, expect, it } from 'vitest'
import { markdownItAdapter } from './markdownItAdapter'
import type { TrMarkdownRenderNode } from '../index.type'

const parse = async (source: string, options = {}) => markdownItAdapter.parse(source, options)

const findNode = (nodes: TrMarkdownRenderNode[], type: string): TrMarkdownRenderNode | undefined => {
  for (const node of nodes) {
    if (node.type === type) return node
    const nested = node.children && findNode(node.children, type)
    if (nested) return nested
  }
  return undefined
}

describe('markdownItAdapter render-node contracts', () => {
  it('preserves ordered-list starts, task state, and table alignment', async () => {
    const nodes = await parse(
      `3. third
4. fourth

| left | center | right |
| :--- | :----: | ---: |
| a | b | c |`,
    )
    const orderedList = nodes.find((node) => node.type === 'ordered_list_open')
    expect(orderedList?.attrs).toMatchObject({ start: 3 })
    expect(nodes.find((node) => node.type === 'table_open')).toBeDefined()
    const flatten = (items: TrMarkdownRenderNode[]): TrMarkdownRenderNode[] =>
      items.flatMap((node) => [node, ...(node.children ? flatten(node.children) : [])])
    const cells = flatten(nodes).filter((node) => node.type === 'th_open' || node.type === 'td_open')
    expect(cells.map((cell) => cell.attrs?.style)).toEqual([
      'text-align:left',
      'text-align:center',
      'text-align:right',
      'text-align:left',
      'text-align:center',
      'text-align:right',
    ])

    const taskNodes = await parse('- [x] done\n- [ ] todo')
    expect(findNode(taskNodes, 'text')?.text).toBe('done')
  })

  it('maps fenced code to a source-preserving node with language and positions', async () => {
    const source = 'before\n```typescript\nconst answer = 42\n```\nafter'
    const nodes = await parse(source)
    const code = nodes.find((node) => node.type === 'code-block')
    expect(code).toMatchObject({
      type: 'code-block',
      tag: 'pre',
      text: 'const answer = 42\n',
      attrs: { language: 'typescript' },
      position: { lineStart: 1, lineEnd: 4, charStart: 7 },
    })
    expect(code?.position?.charEnd).toBe(source.length - 'after'.length)
  })

  it('keeps nested inline semantics and supported HTML tags as typed nodes', async () => {
    const nodes = await parse('**bold _nested_** and <ins>under <kbd>K</kbd></ins><br />next', { html: true })
    const strong = findNode(nodes, 'strong')
    expect(strong?.children?.map((node) => node.type)).toEqual(['text', 'emphasis'])
    expect(findNode(nodes, 'underline')).toMatchObject({ tag: 'ins' })
    expect(findNode(nodes, 'keyboard')).toMatchObject({ tag: 'kbd' })
    expect(findNode(nodes, 'hardbreak')).toMatchObject({ tag: 'br' })
    const disabled = await parse('<mark>literal</mark>')
    expect(disabled[0]).toMatchObject({
      type: 'paragraph_open',
      children: [{ type: 'text', text: '<mark>literal</mark>' }],
    })
  })

  it('enables math and footnotes only through their parser options', async () => {
    const source = 'Inline $x^2$ and note[^1].\n\n[^1]: Footnote text.\n\n$$y = x$$'
    const disabled = await parse(source)
    expect(findNode(disabled, 'math-inline')).toBeUndefined()
    expect(findNode(disabled, 'footnote-ref')).toBeUndefined()
    const enabled = await parse(source, { math: true, footnotes: true })
    expect(findNode(enabled, 'math-inline')).toMatchObject({ text: 'x^2' })
    expect(findNode(enabled, 'math-block')).toMatchObject({ text: 'y = x' })
    expect(findNode(enabled, 'footnote-ref')).toBeDefined()
    expect(findNode(enabled, 'footnote-block')).toBeDefined()
  })

  it('maps first-party video and custom semantic blocks with normalized attributes', async () => {
    const nodes = await parse(
      '<video src="movie.mp4" controls data-ignored="true"></video>\n\n<tr-thinking title="Reason">\nbody\n</tr-thinking>\n\n<tr-artifact identifier="card" type="image/svg+xml">\nsvg\n</tr-artifact>',
    )
    expect(findNode(nodes, 'video')).toMatchObject({ tag: 'video', attrs: { src: 'movie.mp4', controls: 'true' } })
    expect(findNode(nodes, 'video')?.attrs).not.toHaveProperty('data-ignored')
    expect(findNode(nodes, 'thinking-block')).toMatchObject({
      tag: 'tr-thinking',
      text: 'body',
      attrs: { title: 'Reason' },
    })
    expect(findNode(nodes, 'artifact-block')).toMatchObject({
      tag: 'tr-artifact',
      text: 'svg',
      attrs: { identifier: 'card', type: 'image/svg+xml' },
    })
  })
})
