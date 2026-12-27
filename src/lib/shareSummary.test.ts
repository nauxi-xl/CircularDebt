import { describe, expect, it } from 'vitest'
import { getInitials, memberColor } from './avatar'
import { buildShareSummary } from './shareSummary'

describe('avatar helpers', () => {
  it('generates 2-char Vietnamese initials and deterministic colors', () => {
    expect(getInitials('Nguyễn An')).toBe('NA')
    expect(getInitials('Minh')).toBe('MI')
    expect(memberColor('id-1')).toEqual(memberColor('id-1'))
  })
})

describe('buildShareSummary', () => {
  it('formats summary text cleanly', () => {
    const txt = buildShareSummary(
      'Đà Lạt',
      'minimal',
      [{ from: 'a', to: 'b', amount: 100000, entries: [], directEntries: [], counterEntries: [], adjustments: [] }],
      { a: -100000, b: 100000 },
      [{ id: 'a', name: 'An' }, { id: 'b', name: 'Bình' }]
    )
    expect(txt).toContain('Tổng kết nợ — Đà Lạt')
    expect(txt).toContain('An → Bình')
    expect(txt).toContain('100.000')
  })
})
