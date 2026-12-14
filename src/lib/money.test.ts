import { describe, expect, it } from 'vitest'
import { formatVnd, parseVnd } from './money'

describe('parseVnd', () => {
  it('accepts grouped and plain digits', () => {
    expect(parseVnd('1.500.000')).toBe(1500000)
    expect(parseVnd('1,500,000')).toBe(1500000)
    expect(parseVnd('1 500 000')).toBe(1500000)
    expect(parseVnd(' 200000 ')).toBe(200000)
  })
  it('rejects invalid input', () => {
    for (const s of ['12.5', '-5', '0', '', 'abc', '1.50']) expect(parseVnd(s)).toBeNull()
  })
})
describe('formatVnd', () => {
  it('formats with dots and đồng sign', () => {
    expect(formatVnd(1500000).replace(/\s/g, ' ')).toBe('1.500.000 ₫')
    expect(formatVnd(0).replace(/\s/g, ' ')).toBe('0 ₫')
  })
})
