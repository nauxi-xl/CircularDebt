export interface BankInfo {
  bin: string
  shortName: string
}

export const VIETNAM_BANKS: BankInfo[] = [
  { bin: '970436', shortName: 'Vietcombank (VCB)' },
  { bin: '970407', shortName: 'Techcombank (TCB)' },
  { bin: '970422', shortName: 'MB Bank' },
  { bin: '970416', shortName: 'ACB' },
  { bin: '970418', shortName: 'BIDV' },
  { bin: '970415', shortName: 'VietinBank' },
  { bin: '970423', shortName: 'TPBank' },
  { bin: '970432', shortName: 'VPBank' },
  { bin: '970441', shortName: 'VIB' },
  { bin: '970426', shortName: 'MSB' },
  { bin: '970403', shortName: 'Sacombank' },
  { bin: '970443', shortName: 'SHB' },
  { bin: '970448', shortName: 'OCB' },
  { bin: '970437', shortName: 'HDBank' },
]

export function buildVietQrUrl(opts: {
  bankBin?: string | null
  bankAccount?: string | null
  bankAccountName?: string | null
  amount: number
  info?: string
}): string | null {
  const bin = (opts.bankBin ?? '').replace(/\s+/g, '')
  const acc = (opts.bankAccount ?? '').replace(/\s+/g, '')
  if (!bin || !acc || !Number.isSafeInteger(opts.amount) || opts.amount <= 0) return null
  const params = new URLSearchParams({ amount: String(opts.amount) })
  if (opts.info?.trim()) params.set('addInfo', opts.info.trim())
  if (opts.bankAccountName?.trim()) params.set('accountName', opts.bankAccountName.trim())
  return `https://img.vietqr.io/image/${encodeURIComponent(bin)}-${encodeURIComponent(acc)}-compact2.png?${params.toString()}`
}
