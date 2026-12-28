import { describe, expect, it } from 'vitest'
import { formatVnd, formatVndCompact, formatVndInput, parseVnd } from './money'

describe('parseVnd', () => {
  it('parses integer VND with optional separators', () => {
    expect(parseVnd('150000')).toBe(150000)
    expect(parseVnd('150.000')).toBe(150000)
    expect(parseVnd('150,000')).toBe(150000)
    expect(parseVnd('1 500 000')).toBe(1500000)
  })

  it('parses shorthands and math expressions (+, -, *, /, parens)', () => {
    expect(parseVnd('150k')).toBe(150000)
    expect(parseVnd('1.5tr')).toBe(1500000)
    expect(parseVnd('45k + 30k')).toBe(75000)
    expect(parseVnd('120.000 - 15k')).toBe(105000)
    expect(parseVnd('150k*2')).toBe(300000)
    expect(parseVnd('45k*3 + 20k')).toBe(155000)
    expect(parseVnd('300k/2')).toBe(150000)
    expect(parseVnd('1.2tr - 150k')).toBe(1050000)
    expect(parseVnd('(45k + 15k) * 2')).toBe(120000)
    expect(parseVnd('45k * 1.5')).toBe(67500)
  })

  it('rejects invalid or non-positive amounts', () => {
    expect(parseVnd('0')).toBeNull()
    expect(parseVnd('-500')).toBeNull()
    expect(parseVnd('1.23')).toBeNull()
    expect(parseVnd('50k - 60k')).toBeNull()
    expect(parseVnd('100k / 0')).toBeNull()
    expect(parseVnd('(45k + 15k')).toBeNull()
    expect(parseVnd('')).toBeNull()
  })
})

describe('formatVnd helpers', () => {
  it('formats VND and compact values', () => {
    expect(formatVnd(150000)).toContain('150.000')
    expect(formatVndCompact(150000)).toBe('150k')
    expect(formatVndCompact(-1500000)).toBe('−1,5tr')
    expect(formatVndInput('150000')).toBe('150.000')
    expect(formatVndInput('45k + 30k')).toBe('45k + 30k')
  })
})
