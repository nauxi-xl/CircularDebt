export function parseVnd(input: string): number | null {
  const s = input.trim()
  if (!/^\d+$/.test(s) && !/^\d{1,3}([.,  ]\d{3})+$/.test(s)) return null
  const n = Number(s.replace(/\D/g, ''))
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

const fmt = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })
export const formatVnd = (n: number): string => fmt.format(n)
