export interface BankInfo {
  bin: string
  shortName: string
  name: string
}

export const VIETNAM_BANKS: BankInfo[] = [
  { bin: '970436', shortName: 'Vietcombank', name: 'NH TMCP Ngoại thương Việt Nam' },
  { bin: '970407', shortName: 'Techcombank', name: 'NH TMCP Kỹ thương Việt Nam' },
  { bin: '970422', shortName: 'MBBank', name: 'NH TMCP Quân đội' },
  { bin: '970418', shortName: 'BIDV', name: 'NH TMCP Đầu tư và Phát triển VN' },
  { bin: '970415', shortName: 'VietinBank', name: 'NH TMCP Công thương Việt Nam' },
  { bin: '970416', shortName: 'ACB', name: 'NH TMCP Á Châu' },
  { bin: '970423', shortName: 'TPBank', name: 'NH TMCP Tiên Phong' },
  { bin: '970432', shortName: 'VPBank', name: 'NH TMCP Việt Nam Thịnh Vượng' },
  { bin: '970405', shortName: 'Agribank', name: 'NH Nông nghiệp và PTNT VN' },
  { bin: '970403', shortName: 'Sacombank', name: 'NH TMCP Sài Gòn Thương Tín' },
  { bin: '970441', shortName: 'VIB', name: 'NH TMCP Quốc tế Việt Nam' },
  { bin: '970437', shortName: 'HDBank', name: 'NH TMCP Phát triển TP.HCM' },
  { bin: '970448', shortName: 'OCB', name: 'NH TMCP Phương Đông' },
  { bin: '970426', shortName: 'MSB', name: 'NH TMCP Hàng Hải' },
  { bin: '970443', shortName: 'SHB', name: 'NH TMCP Sài Gòn - Hà Nội' },
  { bin: '970431', shortName: 'Eximbank', name: 'NH TMCP Xuất Nhập Khẩu' },
  { bin: '970449', shortName: 'LPBank', name: 'NH TMCP Lộc Phát Việt Nam' },
  { bin: '970440', shortName: 'SeABank', name: 'NH TMCP Đông Nam Á' },
  { bin: '970406', shortName: 'DongA Bank', name: 'NH TMCP Đông Á' },
  { bin: '970429', shortName: 'SCB', name: 'NH TMCP Sài Gòn' },
  { bin: '970424', shortName: 'Shinhan Bank', name: 'NH TNHH MTV Shinhan VN' },
  { bin: '970454', shortName: 'BVBank', name: 'NH TMCP Bản Việt' },
  { bin: '970438', shortName: 'BaoViet Bank', name: 'NH TMCP Bảo Việt' },
  { bin: '970428', shortName: 'Nam A Bank', name: 'NH TMCP Nam Á' },
  { bin: '970414', shortName: 'OCEANBANK', name: 'NH TMCP Đại Dương' },
  { bin: '970412', shortName: 'PVcomBank', name: 'NH TMCP Đại Chúng VN' },
  { bin: '970419', shortName: 'NCB', name: 'NH TMCP Quốc Dân' },
  { bin: '970427', shortName: 'VietABank', name: 'NH TMCP Việt Á' },
  { bin: '970433', shortName: 'VietBank', name: 'NH TMCP Việt Nam Thương Tín' },
  { bin: '970400', shortName: 'SaigonBank', name: 'NH TMCP Sài Gòn Công Thương' },
  { bin: '970452', shortName: 'KienlongBank', name: 'NH TMCP Kiên Long' },
  { bin: '970430', shortName: 'PGBank', name: 'NH TMCP Thịnh vượng & Phát triển' },
  { bin: '546034', shortName: 'Cake by VPBank', name: 'NH số Cake by VPBank' },
  { bin: '546035', shortName: 'Ubank by VPBank', name: 'NH số Ubank by VPBank' },
  { bin: '963388', shortName: 'Timo', name: 'NH số Timo by BVBank' },
  { bin: '971025', shortName: 'MoMo', name: 'Ví điện tử MoMo (CTCP Dịch Vụ Di Động Trực Tuyến)' },
]

export function findBankByBin(bin: string): BankInfo | undefined {
  return VIETNAM_BANKS.find((b) => b.bin === bin)
}

export function stripVietnamese(input: string): string {
  return input
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function crc16Ccitt(payload: string): string {
  let crc = 0xffff
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function tlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0')
  return `${tag}${len}${value}`
}

function parseTlvFlat(raw: string): Map<string, string> | null {
  const map = new Map<string, string>()
  let i = 0
  while (i < raw.length) {
    if (i + 4 > raw.length) return null
    const tag = raw.slice(i, i + 2)
    const lenStr = raw.slice(i + 2, i + 4)
    if (!/^\d{2}$/.test(lenStr)) return null
    const len = Number(lenStr)
    if (i + 4 + len > raw.length) return null
    const val = raw.slice(i + 4, i + 4 + len)
    map.set(tag, val)
    i += 4 + len
  }
  return map
}

export function parseEmvTlv(raw: string): Map<string, string> | null {
  if (!raw || raw.length < 12) return null
  const crcIdx = raw.lastIndexOf('6304')
  if (crcIdx < 0 || crcIdx + 8 !== raw.length) return null
  const bodyPlusHeader = raw.slice(0, crcIdx + 4)
  const expectedCrc = raw.slice(crcIdx + 4).toUpperCase()
  if (crc16Ccitt(bodyPlusHeader) !== expectedCrc) return null
  return parseTlvFlat(raw)
}

export interface VietQrInfo {
  bankBin: string
  accountNo: string
  serviceCode: string
}

export function extractVietQrInfo(raw: string | null | undefined): VietQrInfo | null {
  if (!raw) return null
  const top = parseEmvTlv(raw.trim())
  if (!top) return null
  const t38 = top.get('38')
  if (!t38) return null
  const sub38 = parseTlvFlat(t38)
  if (!sub38) return null
  const guid = sub38.get('00')
  if (guid !== 'A000000727') return null
  const t01 = sub38.get('01')
  if (!t01) return null
  const acct = parseTlvFlat(t01)
  if (!acct) return null
  const bankBin = acct.get('00') ?? ''
  const accountNo = acct.get('01') ?? ''
  if (!/^\d{6}$/.test(bankBin) || accountNo.length < 3 || accountNo.length > 32) return null
  const serviceCode = sub38.get('02') ?? 'QRIBFTTA'
  return { bankBin, accountNo, serviceCode }
}

export function buildVietQrPayload(opts: {
  bankBin: string
  accountNo: string
  serviceCode?: string
  amount?: number
  memo?: string
}): string {
  const bankBin = opts.bankBin.trim()
  const accountNo = opts.accountNo.trim()
  const serviceCode = opts.serviceCode?.trim() || 'QRIBFTTA'
  const amt = opts.amount && Number.isFinite(opts.amount) && opts.amount > 0 ? Math.round(opts.amount) : 0
  const memo = opts.memo ? stripVietnamese(opts.memo).slice(0, 50) : ''

  const acctBlock = tlv('00', bankBin) + tlv('01', accountNo)
  const napasBlock = tlv('00', 'A000000727') + tlv('01', acctBlock) + tlv('02', serviceCode)

  let body = ''
  body += tlv('00', '01')
  body += tlv('01', amt > 0 ? '12' : '11')
  body += tlv('38', napasBlock)
  body += tlv('53', '704')
  if (amt > 0) body += tlv('54', String(amt))
  body += tlv('58', 'VN')
  if (memo) body += tlv('62', tlv('08', memo))

  const withCrcTag = `${body}6304`
  return withCrcTag + crc16Ccitt(withCrcTag)
}

export function enrichVietQrPayload(
  basePayload: string | null | undefined,
  amount?: number,
  memo?: string
): string | null {
  const info = extractVietQrInfo(basePayload)
  if (!info) return null
  return buildVietQrPayload({
    bankBin: info.bankBin,
    accountNo: info.accountNo,
    serviceCode: info.serviceCode,
    amount,
    memo,
  })
}

export function defaultTransferMemo(groupName: string, fromName: string, toName: string): string {
  const raw = `${groupName} ${fromName} tra ${toName}`
  return stripVietnamese(raw).slice(0, 50)
}
