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

// --- Recent groups (Home screen) ---
const RECENT_KEY = 'cd:recent_groups'
const MAX_RECENT = 15

export interface RecentGroup {
  code: string
  name: string
  readOnly: boolean
  lastVisited: number
}

export function loadRecentGroups(): RecentGroup[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (x): x is RecentGroup =>
        !!x && typeof x.code === 'string' && typeof x.name === 'string' && typeof x.readOnly === 'boolean'
    )
  } catch {
    return []
  }
}

export function upsertRecentGroup(entry: Omit<RecentGroup, 'lastVisited'>): RecentGroup[] {
  const list = loadRecentGroups().filter(
    (g) => !(g.code.toLowerCase() === entry.code.toLowerCase() && g.readOnly === entry.readOnly)
  )
  const next: RecentGroup[] = [{ ...entry, lastVisited: Date.now() }, ...list].slice(0, MAX_RECENT)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // Storage unavailable
  }
  return next
}

export function removeRecentGroup(code: string, readOnly: boolean): RecentGroup[] {
  const next = loadRecentGroups().filter(
    (g) => !(g.code.toLowerCase() === code.toLowerCase() && g.readOnly === readOnly)
  )
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // Storage unavailable
  }
  return next
}

export function replaceRecentGroupCode(oldCode: string, newCode: string, readOnly: boolean, name?: string): void {
  const list = loadRecentGroups()
  const idx = list.findIndex((g) => g.code.toLowerCase() === oldCode.toLowerCase() && g.readOnly === readOnly)
  if (idx >= 0) {
    list[idx] = { ...list[idx], code: newCode, name: name ?? list[idx].name, lastVisited: Date.now() }
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(list))
    } catch {
      // Storage unavailable
    }
  }
}

// --- Session-scoped PIN unlock (never stored in localStorage) ---
interface SessionPinRecord {
  pin: string
  version: number
}

function pinKey(secret: string): string {
  return `cd:pin:${hashSecret(secret)}`
}

export function loadSessionPin(secret: string, expectedVersion?: number): string | null {
  try {
    const raw = sessionStorage.getItem(pinKey(secret))
    if (!raw) return null
    const parsed = JSON.parse(raw) as SessionPinRecord
    if (!parsed || typeof parsed.pin !== 'string' || typeof parsed.version !== 'number') return null
    if (expectedVersion !== undefined && parsed.version !== expectedVersion) {
      sessionStorage.removeItem(pinKey(secret))
      return null
    }
    return parsed.pin
  } catch {
    return null
  }
}

export function saveSessionPin(secret: string, pin: string, pinVersion: number): void {
  try {
    const payload: SessionPinRecord = { pin, version: pinVersion }
    sessionStorage.setItem(pinKey(secret), JSON.stringify(payload))
  } catch {
    // Storage unavailable
  }
}

export function clearSessionPin(secret: string): void {
  try {
    sessionStorage.removeItem(pinKey(secret))
  } catch {
    // Storage unavailable
  }
}

export function migrateGroupStorage(oldSecret: string, newSecret: string): void {
  for (const suffix of ['me', 'mode', 'pos', 'snapshot']) {
    try {
      const oldRaw = localStorage.getItem(hashedKey(oldSecret, suffix))
      if (oldRaw !== null) {
        localStorage.setItem(hashedKey(newSecret, suffix), oldRaw)
        localStorage.removeItem(hashedKey(oldSecret, suffix))
      }
    } catch {
      // Ignore storage errors
    }
  }
  try {
    const oldPin = sessionStorage.getItem(pinKey(oldSecret))
    if (oldPin !== null) {
      sessionStorage.setItem(pinKey(newSecret), oldPin)
      sessionStorage.removeItem(pinKey(oldSecret))
    }
  } catch {
    // Ignore storage errors
  }
  replaceRecentGroupCode(oldSecret, newSecret, false)
}
