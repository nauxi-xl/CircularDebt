import { describe, expect, it } from 'vitest'
import { VIETNAM_BANKS, buildVietQrUrl } from './vietqr'

describe('buildVietQrUrl', () => {
  it('builds compact2 URL with trimmed account and encoded query params', () => {
    const url = buildVietQrUrl({
      bankBin: ' 970436 ',
      bankAccount: ' 0123 456 789 ',
      bankAccountName: 'Nguyen Van A',
      amount: 150000,
      info: 'Tra no Da Lat',
    })
    expect(url).toBe('https://img.vietqr.io/image/970436-0123456789-compact2.png?amount=150000&addInfo=Tra+no+Da+Lat&accountName=Nguyen+Van+A')
  })

  it('returns null when bank info or amount is missing/invalid', () => {
    expect(buildVietQrUrl({ bankBin: '', bankAccount: '123', amount: 1000 })).toBeNull()
    expect(buildVietQrUrl({ bankBin: '970436', bankAccount: '   ', amount: 1000 })).toBeNull()
    expect(buildVietQrUrl({ bankBin: '970436', bankAccount: '123', amount: 0 })).toBeNull()
    expect(buildVietQrUrl({ bankBin: '970436', bankAccount: '123', amount: 12.5 })).toBeNull()
    expect(VIETNAM_BANKS.some((b) => b.bin === '970436')).toBe(true)
  })
})
