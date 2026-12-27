const PALETTE = [
  { bg: '#dcfce7', fg: '#15803d', border: '#86efac' },
  { bg: '#dbeafe', fg: '#1d4ed8', border: '#93c5fd' },
  { bg: '#fef3c7', fg: '#b45309', border: '#fcd34d' },
  { bg: '#fce7f3', fg: '#be185d', border: '#f9a8d4' },
  { bg: '#ede9fe', fg: '#6d28d9', border: '#c4b5fd' },
  { bg: '#ffedd5', fg: '#c2410c', border: '#fdba74' },
  { bg: '#ccfbf1', fg: '#0f766e', border: '#5eead4' },
  { bg: '#f1f5f9', fg: '#334155', border: '#cbd5e1' },
]

export function memberColor(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0
  }
  return PALETTE[h % PALETTE.length]
}

export function getInitials(name: string, _allNames?: string[]): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
