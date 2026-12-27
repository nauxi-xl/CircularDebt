export function hashSecret(secret: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < secret.length; i++) {
    const c = secret.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0
  }
  return `${h1.toString(16)}-${h2.toString(16)}`
}

function hashedKey(secret: string, suffix: string): string {
  return `cd:${hashSecret(secret)}:${suffix}`
}

function legacyKey(secret: string, suffix: string): string {
  return `cd:${secret}:${suffix}`
}

export function loadGroupPref<T>(secret: string, suffix: string, fallback: T): T {
  const hk = hashedKey(secret, suffix)
  try {
    const raw = localStorage.getItem(hk)
    if (raw !== null) return JSON.parse(raw) as T
    const lk = legacyKey(secret, suffix)
    const legacyRaw = localStorage.getItem(lk)
    if (legacyRaw !== null) {
      const parsed = JSON.parse(legacyRaw) as T
      localStorage.setItem(hk, legacyRaw)
      localStorage.removeItem(lk)
      return parsed
    }
  } catch {
    // Storage unavailable or malformed JSON
  }
  return fallback
}

export function saveGroupPref<T>(secret: string, suffix: string, value: T): void {
  const hk = hashedKey(secret, suffix)
  try {
    localStorage.setItem(hk, JSON.stringify(value))
    localStorage.removeItem(legacyKey(secret, suffix))
  } catch {
    // Storage unavailable
  }
}

export function loadMyMemberId(secret: string): string | null {
  return loadGroupPref<string | null>(secret, 'me', null)
}

export function saveMyMemberId(secret: string, memberId: string | null): void {
  saveGroupPref(secret, 'me', memberId)
}

export interface GroupSnapshot<T> {
  data: T
  cachedAt: number
}

export function saveGroupSnapshot<T>(secret: string, data: T): void {
  const hk = hashedKey(secret, 'snapshot')
  try {
    const payload: GroupSnapshot<T> = { data, cachedAt: Date.now() }
    localStorage.setItem(hk, JSON.stringify(payload))
  } catch {
    // Ignore QuotaExceededError or private browsing restrictions
  }
}

export function loadGroupSnapshot<T>(secret: string): GroupSnapshot<T> | null {
  const hk = hashedKey(secret, 'snapshot')
  try {
    const raw = localStorage.getItem(hk)
    if (!raw) return null
    const parsed = JSON.parse(raw) as GroupSnapshot<T>
    if (parsed && parsed.data && typeof parsed.cachedAt === 'number') return parsed
  } catch {
    // Ignore malformed JSON
  }
  return null
}
