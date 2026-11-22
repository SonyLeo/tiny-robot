import { describe, expect, it } from 'vitest'
import type { TrMarkdownCitationItem, TrMarkdownRenderNode } from '../index.type'
import {
  applyCitationNodes,
  getCitationHref,
  getCitationIndexFromHref,
  getCitationLabel,
  isCitationHref,
  resolveCitationItemByIndex,
  resolveCitationRenderProps,
} from './citations'

const citations: TrMarkdownCitationItem[] = [
  { url: 'https://example.com/one', title: 'One', summary: 'first' },
  { url: 'https://example.com/two', alt: 'Two' },
]

const freezeTree = (value: TrMarkdownRenderNode[]): TrMarkdownRenderNode[] => {
  for (const node of value) {
    if (node.attrs) Object.freeze(node.attrs)
    if (node.children) freezeTree(node.children)
    Object.freeze(node)
  }
  return Object.freeze(value) as unknown as TrMarkdownRenderNode[]
}

describe('citation helper contracts', () => {
  it('normalizes citation hrefs, labels, indexes, and item lookup', () => {
    expect(getCitationHref(2)).toBe('citation-2')
    expect(getCitationLabel(2)).toBe('[2]')
    expect(getCitationLabel(0)).toBe('[?]')
    expect(getCitationLabel(1.5)).toBe('[?]')
    expect(isCitationHref('citation-2')).toBe(true)
    expect(isCitationHref('Citation-2')).toBe(false)
    expect(isCitationHref('citation-0')).toBe(true)
    expect(getCitationIndexFromHref('citation-2')).toBe(2)
    expect(getCitationIndexFromHref('citation-0')).toBeUndefined()
    expect(getCitationIndexFromHref('https://example.com')).toBeUndefined()
    expect(resolveCitationItemByIndex(citations, 1)).toBe(citations[0])
    expect(resolveCitationItemByIndex(citations, 0)).toBeUndefined()
    expect(resolveCitationItemByIndex(undefined, 1)).toBeUndefined()
    expect(resolveCitationItemByIndex(citations, 3)).toBeUndefined()
  })

  it('prefers a valid citation href and keeps invalid indexes unresolved', () => {
    expect(resolveCitationRenderProps(citations, { href: 'citation-2', index: 1 })).toMatchObject({
      href: 'citation-2',
      index: 2,
      label: '[2]',
      citation: citations[1],
      url: citations[1].url,
      alt: citations[1].alt,
    })
    expect(resolveCitationRenderProps(citations, { index: '1', label: 'Source' })).toMatchObject({
      index: 1,
      label: 'Source',
      citation: citations[0],
    })
    expect(resolveCitationRenderProps(citations, { index: 'invalid' })).toMatchObject({
      index: undefined,
      label: '[?]',
      citation: undefined,
    })
    expect(resolveCitationRenderProps(citations, { index: 0 })).toMatchObject({ index: undefined, label: '[?]' })
    expect(resolveCitationRenderProps(citations, { href: 42 as unknown as string, label: 42 })).toMatchObject({
      href: undefined,
      label: '[?]',
    })
  })
})

describe('applyCitationNodes', () => {
  it('projects citations through nested nodes while skipping protected node types', () => {
    const source: TrMarkdownRenderNode[] = [
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'before [1] and [1] after ' },
          { type: 'strong', children: [{ type: 'text', text: 'nested [2]' }] },
          { type: 'link', attrs: { href: 'https://example.com' }, children: [{ type: 'text', text: 'link [1]' }] },
          { type: 'inline-code', text: '[1]' },
        ],
      },
    ]

    const before = structuredClone(source)
    const result = applyCitationNodes(source, citations)
    expect(source).toEqual(before)
    expect(result).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'before ' },
          { type: 'citation', tag: 'sup', attrs: { href: 'citation-1', index: 1, label: '[1]' } },
          { type: 'text', text: ' and ' },
          { type: 'citation', tag: 'sup', attrs: { href: 'citation-1', index: 1, label: '[1]' } },
          { type: 'text', text: ' after ' },
          {
            type: 'strong',
            children: [
              { type: 'text', text: 'nested ' },
              { type: 'citation', tag: 'sup', attrs: { href: 'citation-2', index: 2, label: '[2]' } },
            ],
          },
          { type: 'link', attrs: { href: 'https://example.com' }, children: [{ type: 'text', text: 'link [1]' }] },
          { type: 'inline-code', text: '[1]' },
        ],
      },
    ])
  })

  it('leaves invalid citation indexes as text and does not mutate a frozen source tree', () => {
    const source = freezeTree([
      {
        type: 'paragraph',
        children: [{ type: 'text', text: '[0] [3] [x] [1]' }],
      },
    ])

    const result = applyCitationNodes(source, citations)
    expect(result).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: '[0] [3] [x] ' },
          { type: 'citation', tag: 'sup', attrs: { href: 'citation-1', index: 1, label: '[1]' } },
        ],
      },
    ])
    expect(source[0].children?.[0].text).toBe('[0] [3] [x] [1]')
  })

  it('is stable when reapplied and clears by projecting the same original parser tree', () => {
    const source: TrMarkdownRenderNode[] = [{ type: 'text', text: 'answer [1]' }]
    const projected = applyCitationNodes(source, citations)

    expect(applyCitationNodes(projected, citations)).toEqual(projected)
    expect(applyCitationNodes(source, undefined)).toBe(source)
    expect(applyCitationNodes(source, [])).toBe(source)
    expect(source).toEqual([{ type: 'text', text: 'answer [1]' }])
  })

  it('does not project citation-like text inside math or HTML nodes', () => {
    const source: TrMarkdownRenderNode[] = [
      { type: 'math-inline', text: 'x = [1]' },
      { type: 'html', children: [{ type: 'text', text: '[1]' }] },
      { type: 'blockquote', children: [{ type: 'text', text: '[1]' }] },
    ]

    expect(applyCitationNodes(source, citations)).toEqual([
      { type: 'math-inline', text: 'x = [1]' },
      { type: 'html', children: [{ type: 'text', text: '[1]' }] },
      {
        type: 'blockquote',
        children: [{ type: 'citation', tag: 'sup', attrs: { href: 'citation-1', index: 1, label: '[1]' } }],
      },
    ])
  })

  it('skips citation markers inside inline and block math ranges', () => {
    const source: TrMarkdownRenderNode[] = [
      {
        type: 'text',
        text: 'outside [1] $x = [1]$ and $$y = [1]$$ then [2]',
      },
      { type: 'text', text: '' },
    ]

    expect(applyCitationNodes(source, citations)).toEqual([
      { type: 'text', text: 'outside ' },
      { type: 'citation', tag: 'sup', attrs: { href: 'citation-1', index: 1, label: '[1]' } },
      { type: 'text', text: ' $x = [1]$ and $$y = [1]$$ then ' },
      { type: 'citation', tag: 'sup', attrs: { href: 'citation-2', index: 2, label: '[2]' } },
      { type: 'text', text: '' },
    ])
  })
})
