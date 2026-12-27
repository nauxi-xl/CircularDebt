import { describe, expect, it } from 'vitest'
import {
  buildVietQrPayload,
  crc16Ccitt,
  defaultTransferMemo,
  enrichVietQrPayload,
  extractVietQrInfo,
  findBankByBin,
  parseEmvTlv,
  stripVietnamese,
} from './vietqr'

describe('vietqr', () => {
  it('strips Vietnamese accents cleanly', () => {
    expect(stripVietnamese('Đà Lạt - An trả Bình!')).toBe('Da Lat - An tra Binh')
  })

  it('builds and parses valid dynamic VietQR payload with CRC16', () => {
    const payload = buildVietQrPayload({
      bankBin: '970436',
      accountNo: '0123456789',
      amount: 150000,
      memo: 'Lẩu tối thứ 7',
    })
    expect(parseEmvTlv(payload)).not.toBeNull()
    const info = extractVietQrInfo(payload)
    expect(info).toEqual({ bankBin: '970436', accountNo: '0123456789', serviceCode: 'QRIBFTTA' })
    expect(payload).toContain('5406150000')
    expect(payload).toContain('0813Lau toi thu 7')
    const body = payload.slice(0, -4)
    expect(crc16Ccitt(body)).toBe(payload.slice(-4))
  })

  it('enriches static VietQR payload with amount and memo', () => {
    const staticQr = buildVietQrPayload({ bankBin: '970422', accountNo: '999888777' })
    expect(staticQr.includes('540')).toBe(false)
    const dynamicQr = enrichVietQrPayload(staticQr, 225000, 'Tra no Binh')
    expect(dynamicQr).not.toBeNull()
    expect(parseEmvTlv(dynamicQr!)).not.toBeNull()
    expect(dynamicQr).toContain('5406225000')
    expect(dynamicQr).toContain('Tra no Binh')
  })

  it('rejects non-VietQR or corrupted CRC strings', () => {
    expect(extractVietQrInfo('https://example.com')).toBeNull()
    const valid = buildVietQrPayload({ bankBin: '970407', accountNo: '1903123456' })
    const corrupted = valid.slice(0, -1) + (valid.endsWith('0') ? '1' : '0')
    expect(extractVietQrInfo(corrupted)).toBeNull()
  })

  it('creates concise default memo and resolves MoMo BIN', () => {
    expect(defaultTransferMemo('Đà Lạt 2026', 'An', 'Bình')).toBe('Da Lat 2026 An tra Binh')
    expect(findBankByBin('971025')?.shortName).toBe('MoMo')
  })
})
