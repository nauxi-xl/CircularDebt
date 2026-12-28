export const MAX_VND_AMOUNT = 100_000_000_000 // 100 tỷ VNĐ

function parseNumberLiteral(raw: string, allowDecimalScalar: boolean): number | null {
  const s = raw.trim().toLowerCase()
  if (!s) return null

  const unitMatch = /^(.+?)(tr|trieu|m|k|nghin|ngan|vnd|d)$/.exec(s)
  if (unitMatch) {
    const numPart = unitMatch[1].trim().replace(/,/g, '.')
    const u = unitMatch[2]
    const mult =
      u === 'k' || u === 'nghin' || u === 'ngan'
        ? 1_000
        : u === 'tr' || u === 'trieu' || u === 'm'
          ? 1_000_000
          : 1
    if (!/^\d+(\.\d{1,3})?$/.test(numPart)) return null
    const val = Number(numPart) * mult
    return Number.isFinite(val) && val > 0 ? val : null
  }

  if (/^\d+$/.test(s) || /^\d{1,3}([., ]\d{3})+$/.test(s)) {
    const n = Number(s.replace(/\D/g, ''))
    return Number.isSafeInteger(n) && n > 0 ? n : null
  }

  if (allowDecimalScalar) {
    const dec = s.replace(/,/g, '.')
    if (/^\d+(\.\d{1,4})?$/.test(dec)) {
      const n = Number(dec)
      return Number.isFinite(n) && n > 0 ? n : null
    }
  }

  return null
}

type Token =
  | { type: 'num'; val: number }
  | { type: 'op'; op: '+' | '-' | '*' | '/' | '(' | ')' }

function tokenizeExpr(input: string, hasExprOps: boolean): Token[] | null {
  const normalized = input
    .replace(/[×]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−]/g, '-')
    .trim()
  if (!normalized) return null

  const tokens: Token[] = []
  let i = 0
  while (i < normalized.length) {
    const ch = normalized[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '(' || ch === ')') {
      tokens.push({ type: 'op', op: ch })
      i++
      continue
    }
    let j = i
    while (j < normalized.length && !'+-*/()'.includes(normalized[j])) {
      j++
    }
    const chunk = normalized.slice(i, j).trim()
    const val = parseNumberLiteral(chunk, hasExprOps)
    if (val === null) return null
    tokens.push({ type: 'num', val })
    i = j
  }
  return tokens
}

function evalTokens(tokens: Token[]): number | null {
  let pos = 0

  function parseExpr(): number | null {
    let left = parseTerm()
    if (left === null) return null
    while (pos < tokens.length) {
      const t = tokens[pos]
      if (t.type === 'op' && (t.op === '+' || t.op === '-')) {
        pos++
        const right = parseTerm()
        if (right === null) return null
        left = t.op === '+' ? left + right : left - right
      } else {
        break
      }
    }
    return left
  }

  function parseTerm(): number | null {
    let left = parseFactor()
    if (left === null) return null
    while (pos < tokens.length) {
      const t = tokens[pos]
      if (t.type === 'op' && (t.op === '*' || t.op === '/')) {
        pos++
        const right = parseFactor()
        if (right === null) return null
        if (t.op === '/') {
          if (right === 0) return null
          left = left / right
        } else {
          left = left * right
        }
      } else {
        break
      }
    }
    return left
  }

  function parseFactor(): number | null {
    if (pos >= tokens.length) return null
    const t = tokens[pos]
    if (t.type === 'op' && t.op === '(') {
      pos++
      const inner = parseExpr()
      if (inner === null) return null
      const close = tokens[pos]
      if (!close || close.type !== 'op' || close.op !== ')') return null
      pos++
      return inner
    }
    if (t.type === 'num') {
      pos++
      return t.val
    }
    return null
  }

  const res = parseExpr()
  if (res === null || pos !== tokens.length || !Number.isFinite(res)) return null
  return res
}

/**
 * Parse VND integer amounts including thousand separators ('150.000'),
 * shorthands ('150k', '1.5tr'), and math expressions ('45k*3 + 20k', '300k/2', '(45k + 15k)*2').
 */
export function parseVnd(input: string): number | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  const hasExprOps = /[+\-*/()×÷−]/.test(trimmed)
  if (!hasExprOps) {
    const single = parseNumberLiteral(trimmed, false)
    if (single === null) return null
    const rounded = Math.round(single)
    return Number.isSafeInteger(rounded) && rounded > 0 && rounded <= MAX_VND_AMOUNT ? rounded : null
  }

  const tokens = tokenizeExpr(trimmed, true)
  if (!tokens || tokens.length === 0) return null
  const rawVal = evalTokens(tokens)
  if (rawVal === null) return null
  const rounded = Math.round(rawVal)
  return Number.isSafeInteger(rounded) && rounded > 0 && rounded <= MAX_VND_AMOUNT ? rounded : null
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
