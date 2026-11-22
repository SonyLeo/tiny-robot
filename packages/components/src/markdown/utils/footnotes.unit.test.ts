import { describe, expect, it } from 'vitest'
import {
  getFootnoteAnchorName,
  getFootnoteBackrefHref,
  getFootnoteCaption,
  getFootnoteItemHref,
  getFootnoteItemId,
  getFootnoteRefId,
  getFootnoteReferenceId,
  resolveFootnoteConfig,
} from './footnotes'

describe('footnote configuration', () => {
  it('supports boolean and object enablement with disabled defaults', () => {
    expect(resolveFootnoteConfig()).toEqual({ enabled: false })
    expect(resolveFootnoteConfig(false)).toEqual({ enabled: false })
    expect(resolveFootnoteConfig(true)).toEqual({ enabled: true })
    expect(resolveFootnoteConfig({})).toEqual({ enabled: true })
    expect(resolveFootnoteConfig({ enabled: true })).toEqual({ enabled: true })
    expect(resolveFootnoteConfig({ enabled: false })).toEqual({ enabled: false })
  })
})

describe('footnote identifiers', () => {
  it('uses one-based stable anchors and normalizes string and fractional ids', () => {
    expect(getFootnoteAnchorName(0)).toBe('1')
    expect(getFootnoteAnchorName(2)).toBe('3')
    expect(getFootnoteAnchorName('2.9')).toBe('3')
    expect(getFootnoteAnchorName(-1)).toBe('1')
    expect(getFootnoteAnchorName('invalid')).toBe('1')
    expect(getFootnoteAnchorName(Infinity)).toBe('1')
  })

  it('keeps repeated references distinct by positive sub-id', () => {
    expect(getFootnoteReferenceId(1)).toBe('2')
    expect(getFootnoteReferenceId(1, undefined)).toBe('2')
    expect(getFootnoteReferenceId(1, null)).toBe('2')
    expect(getFootnoteReferenceId(1, 0)).toBe('2')
    expect(getFootnoteReferenceId(1, '2.9')).toBe('2:2')
    expect(getFootnoteReferenceId(1, '0')).toBe('2')
    expect(getFootnoteReferenceId(1, -1)).toBe('2')
    expect(getFootnoteReferenceId(1, 'invalid')).toBe('2')
    expect(getFootnoteReferenceId(1, 2)).not.toBe(getFootnoteReferenceId(1, 3))
  })

  it('derives captions, item ids, and reference links from the same normalized names', () => {
    expect(getFootnoteCaption(0)).toBe('[1]')
    expect(getFootnoteCaption(1, 2)).toBe('[2:2]')
    expect(getFootnoteItemId(1)).toBe('fn2')
    expect(getFootnoteRefId(1, 2)).toBe('fnref2:2')
    expect(getFootnoteItemHref(1)).toBe('#fn2')
    expect(getFootnoteBackrefHref(1, 2)).toBe('#fnref2:2')
  })
})
