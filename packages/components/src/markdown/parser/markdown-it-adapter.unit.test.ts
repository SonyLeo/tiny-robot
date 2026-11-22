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

const findNodes = (nodes: TrMarkdownRenderNode[], type: string): TrMarkdownRenderNode[] =>
  nodes.flatMap((node) => [
    ...(node.type === type ? [node] : []),
    ...(node.children ? findNodes(node.children, type) : []),
  ])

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

  it('keeps inline HTML attributes and falls back safely for malformed or unmatched tags', async () => {
    const nodes = await parse(
      'before <span data-kind="note">inside</span> <input disabled> <ins>under</sup> <span>orphan</div> <br></br> <!-- comment --> after',
      { html: true },
    )
    const htmlNodes = findNodes(nodes, 'html-inline')
    const html = htmlNodes[0]

    expect(html).toMatchObject({
      tag: 'span',
      attrs: { 'data-kind': 'note' },
      children: [{ type: 'text', text: 'inside' }],
    })
    expect(nodes[0]?.children).toEqual(
      expect.arrayContaining([{ type: 'html-inline', tag: 'input', attrs: { disabled: '' }, children: [] }]),
    )

    expect(findNode(nodes, 'underline')?.children).toEqual(expect.arrayContaining([{ type: 'text', text: '</sup>' }]))
    expect(htmlNodes[2]).toMatchObject({
      type: 'html-inline',
      tag: 'span',
      children: expect.arrayContaining([{ type: 'text', text: 'orphan' }]),
    })
    expect(findNode(nodes, 'text')?.text).toBe('before ')
    expect(findNode(nodes, 'html-inline-raw')).toMatchObject({ text: '<!-- comment -->' })
  })

  it('maps block HTML, thematic breaks, indented code, and complete source positions', async () => {
    const source = '<div data-kind="block">block</div>\n\n---\n\n    indented\n    code'
    const nodes = await parse(source, { html: true })

    expect(nodes.find((node) => node.type === 'html-block')).toMatchObject({
      type: 'html-block',
      text: '<div data-kind="block">block</div>\n',
    })
    expect(nodes.find((node) => node.type === 'hr')).toEqual({ type: 'hr', tag: 'hr' })
    const code = nodes.find((node) => node.type === 'code-block')
    expect(code).toMatchObject({ type: 'code-block', tag: 'pre', attrs: { language: '' } })
    expect(code?.text).toContain('indented')
    expect(code?.text).toContain('code')
    expect(code?.position).toEqual({
      lineStart: 4,
      lineEnd: 6,
      charStart: source.indexOf('    indented'),
      charEnd: source.length,
    })
  })

  it('preserves inline links, images, deletion, hardbreaks, and the softbreak after an explicit break', async () => {
    const nodes = await parse(
      'a `code` [link](https://example.com "Example") ![alt](image.png "Image") ~~gone~~  \n<br>\nafter',
      { html: true },
    )
    const link = findNode(nodes, 'link')
    const image = findNode(nodes, 'image')

    expect(findNode(nodes, 'inline-code')).toMatchObject({ tag: 'code', text: 'code' })
    expect(link).toMatchObject({
      tag: 'a',
      attrs: { href: 'https://example.com', title: 'Example' },
      children: [{ type: 'text', text: 'link' }],
    })
    expect(image).toMatchObject({
      tag: 'img',
      attrs: { src: 'image.png', title: 'Image', alt: 'alt' },
    })
    expect(findNode(nodes, 'delete')).toMatchObject({ children: [{ type: 'text', text: 'gone' }] })
    const paragraph = nodes.find((node) => node.type === 'paragraph_open')
    expect(paragraph?.children?.filter((node) => node.type === 'hardbreak')).toHaveLength(2)
    expect(paragraph?.children?.some((node) => node.type === 'softbreak')).toBe(false)
  })

  it('supports object feature options and keeps ordinary math fences as code', async () => {
    const source = 'Inline $x$ and note[^1].\n\n[^1]: Footnote text.\n\n```math\ny = x\n```'
    const disabled = await parse(source, { math: { enabled: false }, footnotes: { enabled: false } })
    expect(findNode(disabled, 'math-inline')).toBeUndefined()
    expect(findNode(disabled, 'footnote-ref')).toBeUndefined()
    expect(findNode(disabled, 'code-block')).toMatchObject({ attrs: { language: 'math' }, text: 'y = x\n' })

    const enabled = await parse(source, { math: { enabled: true }, footnotes: { enabled: true } })
    expect(findNode(enabled, 'math-inline')).toMatchObject({ text: 'x' })
    expect(findNode(enabled, 'math-block')).toMatchObject({ text: 'y = x\n' })
    expect(findNode(enabled, 'footnote-backref')).toMatchObject({ tag: 'a' })
  })

  it('adds task checkbox nodes for empty task items and preserves unchecked state', async () => {
    const nodes = await parse('- [x]\n- [ ] todo')
    const list = nodes.find((node) => node.type === 'bullet_list_open')
    const taskItems = list?.children?.filter((node) => node.type === 'list_item_open' && node.attrs?.task) || []

    expect(taskItems).toHaveLength(2)
    expect(taskItems.map((node) => node.attrs?.checked)).toEqual([true, false])
    expect(findNode(nodes, 'task-checkbox')).toMatchObject({ tag: 'input', attrs: { checked: true } })
    expect(findNode(nodes, 'text')?.text).toBe('todo')

    const ordinaryItem = await parse('- ordinary')
    expect(findNode(ordinaryItem, 'list_item_open')?.attrs).toBeUndefined()

    const nonTextFirstChild = await parse('- **bold** item')
    expect(findNode(nonTextFirstChild, 'list_item_open')?.attrs).toBeUndefined()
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
