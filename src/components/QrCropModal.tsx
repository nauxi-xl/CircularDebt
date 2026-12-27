import { Check, Crop, Image as ImageIcon, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { detectQrCropBox, loadImageFromFile, renderCroppedQr, scanQrFromImage, type CropRect } from '../lib/qrImage'
import { extractVietQrInfo, findBankByBin } from '../lib/vietqr'

interface Props {
  file: File
  memberName: string
  onCancel: () => void
  onSave: (dataUrl: string, qrPayload: string | null) => Promise<void>
}

export default function QrCropModal({ file, memberName, onCancel, onSave }: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [autoDetected, setAutoDetected] = useState(false)
  const [detectedPayload, setDetectedPayload] = useState<string | null>(null)
  const [useCrop, setUseCrop] = useState(true)
  const [rect, setRect] = useState<CropRect>({ x: 0.15, y: 0.25, w: 0.7, h: 0.7, size: 0.7 })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ startX: number; startY: number; rx: number; ry: number } | null>(null)

  useEffect(() => {
    let alive = true
    loadImageFromFile(file)
      .then((loaded) => {
        if (!alive) return
        setImg(loaded)
        const scanned = scanQrFromImage(loaded)
        if (scanned) {
          setAutoDetected(true)
          setRect(scanned.rect)
          setDetectedPayload(extractVietQrInfo(scanned.payload) ? scanned.payload : null)
          setUseCrop(true)
        } else {
          setAutoDetected(false)
          setDetectedPayload(null)
          const iw = loaded.naturalWidth || loaded.width
          const ih = loaded.naturalHeight || loaded.height
          const side = Math.min(iw, ih) * 0.7
          const w = side / iw
          const h = side / ih
          setRect({ x: (1 - w) / 2, y: (1 - h) / 2, w, h, size: 0.7 })
          setUseCrop(true)
        }
      })
      .catch((e: Error) => { if (alive) setErr(e.message) })
    return () => { alive = false }
  }, [file])

  const previewUrl = useMemo(() => {
    if (!img) return ''
    try {
      return renderCroppedQr(img, useCrop ? rect : null)
    } catch {
      return ''
    }
  }, [img, useCrop, rect])

  function updateSize(pct: number) {
    if (!img) return
    const iw = img.naturalWidth || img.width
    const ih = img.naturalHeight || img.height
    const side = Math.min(iw, ih) * (pct / 100)
    const w = side / iw
    const h = side / ih
    const cx = rect.x + rect.w / 2
    const cy = rect.y + rect.h / 2
    setRect({
      x: Math.max(-0.05, Math.min(1.05 - w, cx - w / 2)),
      y: Math.max(-0.05, Math.min(1.05 - h, cy - h / 2)),
      w,
      h,
      size: pct / 100,
    })
  }

  async function handleSave() {
    if (!img || busy) return
    setBusy(true); setErr('')
    try {
      const dataUrl = renderCroppedQr(img, useCrop ? rect : null)
      await onSave(dataUrl, detectedPayload)
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  const sizePct = Math.round(rect.size * 100)

  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="dialog wide">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Ảnh QR của {memberName}</h2>
          <button type="button" className="btn sm icon-btn" onClick={onCancel} aria-label="Đóng"><X size={16} /></button>
        </div>

        {img && (
          <div className={autoDetected ? 'callout info' : 'callout warn'}>
            <div className="callout-body">
              {autoDetected
                ? 'Đã tự động nhận diện và cắt gọn mã QR kèm viền trắng an toàn.'
                : 'Chưa tự nhận diện được mã QR. Bạn có thể kéo khung xanh chọn vùng QR hoặc giữ ảnh gốc.'}
              {detectedPayload && (() => {
                const info = extractVietQrInfo(detectedPayload)
                if (!info) return null
                const bank = findBankByBin(info.bankBin)
                return (
                  <div style={{ marginTop: 4 }}>
                    <b>VietQR động:</b> {bank ? bank.shortName : `BIN ${info.bankBin}`} · {info.accountNo} (sẽ tự điền số tiền khi trả nợ)
                  </div>
                )
              })()}
            </div>
          </div>
        )}

        <div className="seg" style={{ marginBottom: 12 }}>
          <button type="button" className={useCrop ? 'on' : ''} onClick={() => setUseCrop(true)}>
            <Crop size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />Đã cắt QR
          </button>
          <button type="button" className={!useCrop ? 'on' : ''} onClick={() => setUseCrop(false)}>
            <ImageIcon size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />Ảnh gốc
          </button>
        </div>

        {img && useCrop && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ textAlign: 'center', marginBottom: 8 }}>
              <div
                ref={stageRef}
                className="crop-stage"
                onPointerMove={(e) => {
                  if (!dragRef.current || !stageRef.current) return
                  const box = stageRef.current.getBoundingClientRect()
                  if (!box.width || !box.height) return
                  const dx = (e.clientX - dragRef.current.startX) / box.width
                  const dy = (e.clientY - dragRef.current.startY) / box.height
                  setRect((r) => ({
                    ...r,
                    x: Math.max(-0.05, Math.min(1.05 - r.w, dragRef.current!.rx + dx)),
                    y: Math.max(-0.05, Math.min(1.05 - r.h, dragRef.current!.ry + dy)),
                  }))
                }}
                onPointerUp={() => { dragRef.current = null }}
                onPointerCancel={() => { dragRef.current = null }}
              >
                <img src={img.src} alt="Ảnh gốc" draggable={false} />
                <div
                  className="crop-box"
                  style={{
                    left: `${rect.x * 100}%`,
                    top: `${rect.y * 100}%`,
                    width: `${rect.w * 100}%`,
                    height: `${rect.h * 100}%`,
                  }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId)
                    dragRef.current = { startX: e.clientX, startY: e.clientY, rx: rect.x, ry: rect.y }
                  }}
                />
              </div>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="qr-size">Kích thước khung cắt ({sizePct}%)</label>
              <input
                id="qr-size"
                type="range"
                min={20}
                max={100}
                value={Math.min(100, Math.max(20, sizePct))}
                onChange={(e) => updateSize(Number(e.target.value))}
                style={{ minHeight: 24, padding: 0 }}
              />
            </div>
          </div>
        )}

        {previewUrl && (
          <div className="card" style={{ textAlign: 'center', marginBottom: 12 }}>
            <div className="muted" style={{ marginBottom: 6 }}>Xem trước ảnh sẽ lưu</div>
            <img src={previewUrl} alt="Xem trước QR" style={{ maxWidth: 160, width: '100%', borderRadius: 6, background: '#fff' }} />
          </div>
        )}

        {err && <div className="err" role="alert">{err}</div>}

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" disabled={busy} onClick={onCancel}>Hủy</button>
          <button type="button" className="btn primary" disabled={busy || !img} onClick={handleSave}>
            <Check size={16} />{busy ? 'Đang lưu…' : 'Lưu ảnh QR'}
          </button>
        </div>
      </div>
    </div>
  )
}
