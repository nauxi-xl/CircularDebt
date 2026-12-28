import { describe, expect, it } from 'vitest'
import {
  formatGroupCodeDisplay,
  generateBase32Code,
  isAutoShortCode,
  isLegacyHexSecret,
  parseJoinInput,
  validateCustomCode,
} from './groupCode'

describe('groupCode', () => {
  it('validates and normalizes custom group codes', () => {
    expect(validateCustomCode('Nhom-Da-Lat')).toEqual({ valid: true, normalized: 'nhom-da-lat' })
    expect(validateCustomCode('  team2026  ')).toEqual({ valid: true, normalized: 'team2026' })

    expect(validateCustomCode('ab').valid).toBe(false)
    expect(validateCustomCode('nhóm 1').valid).toBe(false)
    expect(validateCustomCode('--abc').valid).toBe(false)
    expect(validateCustomCode('-abc').valid).toBe(false)
    expect(validateCustomCode('abc-').valid).toBe(false)
    expect(validateCustomCode('a'.repeat(33)).valid).toBe(false)
  })

  it('generates 8-char Base32 codes without ambiguous 0/O/1/I', () => {
    const sample = generateBase32Code(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]))
    expect(sample).toMatch(/^[a-hj-np-z2-9]{4}-[a-hj-np-z2-9]{4}$/)
    expect(sample).not.toMatch(/[0o1i]/)
    expect(isAutoShortCode(sample)).toBe(true)
    expect(formatGroupCodeDisplay(sample)).toBe(sample.toUpperCase())
  })

  it('keeps legacy 64-hex detection and display formatting', () => {
    const hex = 'a'.repeat(64)
    expect(isLegacyHexSecret(hex)).toBe(true)
    expect(formatGroupCodeDisplay(hex)).toBe('aaaaaaaa…aaaaaa')
  })

  it('parses join input from URLs, hash fragments, and bare codes', () => {
    expect(parseJoinInput('https://example.com/#/g/nhom-da-lat')).toEqual({
      code: 'nhom-da-lat',
      hintMode: 'edit',
    })
    expect(parseJoinInput('/#/v/ABCD-EFGH')).toEqual({
      code: 'ABCD-EFGH',
      hintMode: 'view',
    })
    expect(parseJoinInput('abcd efgh')).toEqual({
      code: 'abcd-efgh',
      hintMode: 'auto',
    })
    expect(parseJoinInput('Nhom-Da-Lat')).toEqual({
      code: 'Nhom-Da-Lat',
      hintMode: 'auto',
    })
    expect(parseJoinInput('   ')).toBeNull()
  })
})
