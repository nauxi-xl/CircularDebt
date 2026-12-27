export const MAX_VND_AMOUNT = 100_000_000_000 // 100 tỷ VNĐ

function parseSingleTerm(raw: string): number | null {
  const s = raw.trim().toLowerCase()
  if (!s) return null

  const unitMatch = /^(.+?)(tr|k|m)$/.exec(s)
  if (unitMatch) {
    const numPart = unitMatch[1].trim().replace(/,/g, '.')
    const unit = unitMatch[2] === 'k' ? 1_000 : 1_000_000
    if (!/^\d+(\.\d{1,3})?$/.test(numPart)) return null
    const val = Math.round(Number(numPart) * unit)
    return Number.isSafeInteger(val) && val > 0 ? val : null
  }

  if (/^\d+$/.test(s) || /^\d{1,3}([., ]\d{3})+$/.test(s)) {
    const n = Number(s.replace(/\D/g, ''))
    return Number.isSafeInteger(n) && n > 0 ? n : null
  }

  return null
}

/**
 * Parse VND integer amounts including thousand separators ('150.000'),
 * shorthands ('150k', '1.5tr'), and simple +/- expressions ('45k + 30k').
 */
export function parseVnd(input: string): number | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  if (!/[+-]/.test(trimmed)) {
    const single = parseSingleTerm(trimmed)
    return single !== null && single <= MAX_VND_AMOUNT ? single : null
  }

  const normalized = trimmed.replace(/\s+/g, '')
  if (/^[+-]|[+-]$|[+-]{2}/.test(normalized)) return null

  const tokens = normalized.split(/([+-])/).filter(Boolean)
  let acc = 0
  let sign = 1
  for (const tok of tokens) {
    if (tok === '+') { sign = 1; continue }
    if (tok === '-') { sign = -1; continue }
    const val = parseSingleTerm(tok)
    if (val === null) return null
    acc += sign * val
  }

  return Number.isSafeInteger(acc) && acc > 0 && acc <= MAX_VND_AMOUNT ? acc : null
}

/**
 * Format pure-digit inputs with '.' thousand separators while typing,
 * leaving shorthand or math expressions untouched until blur/submit.
 */
export function formatVndInput(raw: string): string {
  const stripped = raw.replace(/\s+/g, '')
  if (/^[0-9.]+$/.test(stripped) && !stripped.includes('..')) {
    const digits = stripped.replace(/\./g, '')
    if (!digits) return ''
    if (/^\d+$/.test(digits)) {
      return Number(digits).toLocaleString('vi-VN')
    }
  }
  return raw
}

const fmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })
export const formatVnd = (n: number): string => fmt.format(n)

export function formatVndCompact(n: number): string {
  const abs = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  if (abs >= 1_000_000) {
    const v = (abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1).replace(/\.0$/, '').replace('.', ',')
    return `${sign}${v}tr`
  }
  if (abs >= 1_000) {
    const v = (abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1).replace(/\.0$/, '').replace('.', ',')
    return `${sign}${v}k`
  }
  return `${sign}${abs}đ`
}
