import jsQR from 'jsqr'

export const MAX_QR_DATA_URL_LEN = 300_000

const DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/

export interface CropRect {
  x: number // normalized 0..1 relative to image width
  y: number // normalized 0..1 relative to image height
  size: number // normalized 0..1 relative to min(width, height) or width? Let's store w, h normalized!
  w: number
  h: number
}

export function isValidQrDataUrl(s: string | null | undefined): s is string {
  return typeof s === 'string' && s.length <= MAX_QR_DATA_URL_LEN && DATA_URL_RE.test(s)
}

export async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  if (!file.type.startsWith('image/')) throw new Error('Vui lòng chọn tệp hình ảnh.')
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'))
    reader.readAsDataURL(file)
  })
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Không giải mã được ảnh.'))
    el.src = rawUrl
  })
}

export interface QrScanResult {
  rect: CropRect
  payload: string
}

export function scanQrFromImage(img: HTMLImageElement): QrScanResult | null {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return null

  const maxScanDim = 1400
  const scale = Math.min(1, maxScanDim / Math.max(iw, ih))
  const sw = Math.max(1, Math.round(iw * scale))
  const sh = Math.max(1, Math.round(ih * scale))

  const canvas = document.createElement('canvas')
  canvas.width = sw
  canvas.height = sh
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, sw, sh)
  ctx.drawImage(img, 0, 0, sw, sh)

  const imgData = ctx.getImageData(0, 0, sw, sh)
  const code = jsQR(imgData.data, sw, sh, { inversionAttempts: 'attemptBoth' })
  if (!code) return null

  const pts = [
    code.location.topLeftCorner,
    code.location.topRightCorner,
    code.location.bottomRightCorner,
    code.location.bottomLeftCorner,
  ]
  const minX = Math.min(...pts.map((p) => p.x))
  const maxX = Math.max(...pts.map((p) => p.x))
  const minY = Math.min(...pts.map((p) => p.y))
  const maxY = Math.max(...pts.map((p) => p.y))

  const bw = maxX - minX
  const bh = maxY - minY
  const side = Math.max(bw, bh)
  if (side <= 0) return null

  // Add 10% quiet zone on each side
  const pad = side * 0.1
  const totalSide = side + pad * 2
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2

  return {
    rect: {
      x: (cx - totalSide / 2) / sw,
      y: (cy - totalSide / 2) / sh,
      w: totalSide / sw,
      h: totalSide / sh,
      size: totalSide / Math.min(sw, sh),
    },
    payload: code.data ?? '',
  }
}

export function detectQrCropBox(img: HTMLImageElement): CropRect | null {
  return scanQrFromImage(img)?.rect ?? null
}

export async function decodeQrPayloadFromDataUrl(dataUrl: string): Promise<string | null> {
  if (!isValidQrDataUrl(dataUrl)) return null
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => resolve(null)
    el.src = dataUrl
  })
  if (!img) return null
  return scanQrFromImage(img)?.payload ?? null
}

export function renderCroppedQr(img: HTMLImageElement, rect: CropRect | null): string {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  const maxDim = 512

  let sx = 0
  let sy = 0
  let sw = iw
  let sh = ih

  if (rect) {
    sx = rect.x * iw
    sy = rect.y * ih
    sw = Math.max(1, rect.w * iw)
    sh = Math.max(1, rect.h * ih)
  }

  const scale = Math.min(1, maxDim / Math.max(1, sw, sh))
  const cw = Math.max(1, Math.round(sw * scale))
  const ch = Math.max(1, Math.round(sh * scale))

  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, cw, ch)
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch)

  for (const [mime, q] of [['image/webp', 0.85], ['image/jpeg', 0.82], ['image/jpeg', 0.65]] as const) {
    const out = canvas.toDataURL(mime, q)
    if (isValidQrDataUrl(out)) return out
  }
  throw new Error('Ảnh QR quá lớn sau khi nén. Hãy chọn ảnh nhẹ hơn.')
}

export async function compressQrImage(file: File): Promise<string> {
  const img = await loadImageFromFile(file)
  const autoRect = detectQrCropBox(img)
  return renderCroppedQr(img, autoRect)
}
