export const BASE32_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function normalizeCustomCode(raw: string): string {
  return raw.trim().toLowerCase()
}

export function validateCustomCode(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeCustomCode(raw)
  if (normalized.length < 4 || normalized.length > 32) {
    return { valid: false, normalized, error: 'Mã nhóm phải từ 4 đến 32 ký tự.' }
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Chỉ dùng a-z, 0-9 và dấu gạch nối (-) ở giữa (không ở đầu/cuối, không --).',
    }
  }
  return { valid: true, normalized }
}

export function generateBase32Code(bytes?: Uint8Array): string {
  const buf = bytes && bytes.length >= 8 ? bytes : crypto.getRandomValues(new Uint8Array(8))
  let out = ''
  for (let i = 0; i < 8; i++) {
    if (i === 4) out += '-'
    out += BASE32_ALPHABET[buf[i] % 32]
  }
  return out.toLowerCase()
}

export function isLegacyHexSecret(code: string): boolean {
  return /^[0-9a-f]{64}$/i.test(code.trim())
}

export function isAutoShortCode(code: string): boolean {
  return /^[a-hj-np-z2-9]{4}-?[a-hj-np-z2-9]{4}$/i.test(code.trim())
}

export function formatGroupCodeDisplay(code: string): string {
  const trimmed = code.trim()
  if (!trimmed) return ''
  if (isLegacyHexSecret(trimmed)) {
    return `${trimmed.slice(0, 8)}…${trimmed.slice(-6)}`
  }
  if (isAutoShortCode(trimmed)) {
    const clean = trimmed.replace(/-/g, '').toUpperCase()
    return `${clean.slice(0, 4)}-${clean.slice(4)}`
  }
  return trimmed.toLowerCase()
}

export interface ParsedJoinInput {
  code: string
  hintMode: 'edit' | 'view' | 'auto'
}

export function parseJoinInput(raw: string): ParsedJoinInput | null {
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed) return null

  const urlMatch = /(?:^|#|\/)(g|v)\/([A-Za-z0-9_-]+)(?:[?#].*)?$/.exec(trimmed)
  if (urlMatch) {
    const hintMode = urlMatch[1].toLowerCase() === 'v' ? 'view' : 'edit'
    const code = urlMatch[2].trim()
    return code.length >= 4 ? { code, hintMode } : null
  }

  const compact = trimmed.replace(/\s+/g, '-')
  if (/^[A-Za-z0-9_-]{4,64}$/.test(compact)) {
    return { code: compact, hintMode: 'auto' }
  }

  return null
}
