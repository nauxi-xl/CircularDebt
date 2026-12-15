import { describe, expect, it } from 'vitest'
import { MAX_QR_DATA_URL_LEN, isValidQrDataUrl } from './qrImage'

describe('isValidQrDataUrl', () => {
  it('accepts valid png, jpeg, and webp base64 data URLs within size limit', () => {
    expect(isValidQrDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true)
    expect(isValidQrDataUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe(true)
    expect(isValidQrDataUrl('data:image/webp;base64,UklGRh4=')).toBe(true)
  })

  it('rejects svg, javascript, empty, malformed, and oversized data URLs', () => {
    expect(isValidQrDataUrl('')).toBe(false)
    expect(isValidQrDataUrl(null)).toBe(false)
    expect(isValidQrDataUrl(undefined)).toBe(false)
    expect(isValidQrDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false)
    expect(isValidQrDataUrl('javascript:alert(1)')).toBe(false)
    expect(isValidQrDataUrl('https://example.com/qr.png')).toBe(false)
    expect(isValidQrDataUrl('data:image/png;base64,' + 'A'.repeat(MAX_QR_DATA_URL_LEN))).toBe(false)
  })
})
