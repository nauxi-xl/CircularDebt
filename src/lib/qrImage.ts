export const MAX_QR_DATA_URL_LEN = 300_000

const DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/

export function isValidQrDataUrl(s: string | null | undefined): s is string {
  return typeof s === 'string' && s.length <= MAX_QR_DATA_URL_LEN && DATA_URL_RE.test(s)
}

export async function compressQrImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Vui lòng chọn tệp hình ảnh.')
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'))
    reader.readAsDataURL(file)
  })
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Không giải mã được ảnh.'))
    el.src = rawUrl
  })
  const maxDim = 512
  const scale = Math.min(1, maxDim / Math.max(1, img.width, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)

  for (const [mime, q] of [['image/webp', 0.85], ['image/jpeg', 0.82], ['image/jpeg', 0.65]] as const) {
    const out = canvas.toDataURL(mime, q)
    if (isValidQrDataUrl(out)) return out
  }
  throw new Error('Ảnh QR quá lớn sau khi nén. Hãy chọn ảnh nhẹ hơn.')
}
