import { useState } from 'react'
import { addCategory, addMember, deleteCategory, deleteMember, renameCategory, updateMemberQr } from '../api'
import { toCsv, toJson } from '../lib/export'
import { compressQrImage, isValidQrDataUrl } from '../lib/qrImage'
import type { Member } from '../types'
import type { ScreenProps } from './props'

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function Manage({ secret, data, reload }: ScreenProps) {
  const [member, setMember] = useState('')
  const [cat, setCat] = useState('')
  const [parent, setParent] = useState('')
  const [err, setErr] = useState('')
  const run = async (f: () => Promise<unknown>) => {
    setErr('')
    try { await f(); await reload() } catch (e) { setErr((e as Error).message) }
  }
  const parents = data.categories.filter((c) => !c.parentId)
  const dup = (list: { name: string }[], n: string) => list.some((x) => x.name.trim().toLowerCase() === n.trim().toLowerCase())
  const add = (list: { name: string }[], n: string, f: () => Promise<unknown>) => {
    if (dup(list, n)) return setErr(`“${n.trim()}” đã tồn tại.`)
    run(f)
  }
  return (
    <div className="ov" style={{ gridTemplateColumns: '1fr' }}>
      {err && <div className="err" role="alert">{err}</div>}
      <section>
        <h2>Thành viên</h2>
        {data.members.length === 0 && <p className="empty">Chưa có thành viên. Thêm người đầu tiên bên dưới.</p>}
        <div className="list">{data.members.map((m) => (
          <MemberRow key={m.id} m={m} secret={secret} run={run} />
        ))}</div>
        <form className="row" style={{ marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); if (member.trim()) add(data.members, member, async () => { await addMember(secret, member); setMember('') }) }}>
          <input aria-label="Tên thành viên" style={{ flex: 1 }} value={member} onChange={(e) => setMember(e.target.value)} placeholder="Tên thành viên" />
          <button className="btn primary" disabled={!member.trim()}>Thêm</button>
        </form>
      </section>
      <section>
        <h2>Loại chi</h2>
        {data.categories.length === 0 && <p className="empty">Chưa có loại chi. Bạn tự thêm loại cha và loại con theo ý mình.</p>}
        <div className="list">{parents.map((p) => (
          <div key={p.id} style={{ display: 'block' }}>
            <CatRow id={p.id} name={p.name} parentId={null} secret={secret} run={run} bold siblings={parents.map((x) => x.name)} />
            {data.categories.filter((c) => c.parentId === p.id).map((c) => <div key={c.id} style={{ paddingLeft: 16 }}><CatRow id={c.id} name={c.name} parentId={p.id} secret={secret} run={run} siblings={data.categories.filter((x) => x.parentId === p.id).map((x) => x.name)} /></div>)}
          </div>
        ))}</div>
        <form className="row" style={{ marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); if (cat.trim()) add(data.categories.filter((c) => (c.parentId ?? '') === parent), cat, async () => { await addCategory(secret, cat, parent || null); setCat('') }) }}>
          <input aria-label="Tên loại chi" style={{ flex: 1, minWidth: 140 }} value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Tên loại chi" />
          <select aria-label="Loại cha" style={{ width: 'auto' }} value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">Loại cha (không có)</option>
            {parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn primary" disabled={!cat.trim()}>Thêm</button>
        </form>
      </section>
      <section>
        <h2>Sao lưu & xuất dữ liệu</h2>
        <div className="row">
          <button type="button" className="btn" onClick={() => downloadFile(`${data.name || 'circulardebt'}.csv`, toCsv(data), 'text/csv;charset=utf-8')}>Xuất CSV</button>
          <button type="button" className="btn" onClick={() => downloadFile(`${data.name || 'circulardebt'}.json`, toJson(data), 'application/json;charset=utf-8')}>Xuất JSON</button>
        </div>
      </section>
    </div>
  )
}

function MemberRow({ m, secret, run }: { m: Member; secret: string; run: (f: () => Promise<unknown>) => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [qrErr, setQrErr] = useState('')
  const hasQr = isValidQrDataUrl(m.qrImage)

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || busy) return
    setQrErr(''); setBusy(true)
    try {
      const dataUrl = await compressQrImage(file)
      await updateMemberQr(secret, m.id, dataUrl)
      run(async () => {})
      setOpen(false)
    } catch (err) {
      setQrErr((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'block' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <span>{m.name}</span>
          {hasQr && <div className="muted">Đã có ảnh QR</div>}
        </div>
        <span className="row">
          <button type="button" className="btn" onClick={() => { setQrErr(''); setOpen(!open) }}>Ảnh QR</button>
          <button type="button" className="btn danger" onClick={() => run(() => deleteMember(secret, m.id))}>Xóa</button>
        </span>
      </div>
      {open && (
        <div className="card" style={{ marginTop: 8 }}>
          {hasQr && <img src={m.qrImage!} alt={`QR ${m.name}`} style={{ display: 'block', maxWidth: 200, width: '100%', margin: '0 auto 10px', borderRadius: 4, background: '#fff' }} />}
          <div className="field">
            <label htmlFor={`qr-${m.id}`}>{hasQr ? 'Thay ảnh QR ngân hàng' : 'Tải ảnh QR ngân hàng'}</label>
            <input id={`qr-${m.id}`} type="file" accept="image/*" disabled={busy} onChange={onPickFile} />
          </div>
          {qrErr && <div className="err" role="alert">{qrErr}</div>}
          <div className="row">
            {hasQr && (
              <button type="button" className="btn danger" disabled={busy} onClick={() => run(async () => { await updateMemberQr(secret, m.id, null); setOpen(false) })}>Xóa ảnh QR</button>
            )}
            <button type="button" className="btn" disabled={busy} onClick={() => setOpen(false)}>Đóng</button>
          </div>
        </div>
      )}
    </div>
  )
}

function CatRow({ id, name, parentId, secret, run, bold, siblings }: { id: string; name: string; parentId: string | null; secret: string; run: (f: () => Promise<unknown>) => void; bold?: boolean; siblings: string[] }) {
  const [edit, setEdit] = useState<string | null>(null)
  const ok = edit !== null && edit.trim() !== '' && !siblings.some((s) => s.trim().toLowerCase() === edit.trim().toLowerCase() && s !== name)
  if (edit !== null) return (
    <form className="row" style={{ padding: '8px 0' }} onSubmit={(e) => { e.preventDefault(); if (ok) { run(() => renameCategory(secret, id, edit, parentId)); setEdit(null) } }}>
      <input aria-label="Tên mới" autoFocus style={{ flex: 1, minWidth: 120 }} value={edit} onChange={(e) => setEdit(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setEdit(null)} />
      <button className="btn primary" disabled={!ok}>Lưu</button>
      <button type="button" className="btn" onClick={() => setEdit(null)}>Hủy</button>
    </form>
  )
  return (
    <div className="row" style={{ justifyContent: 'space-between', padding: '8px 0' }}>
      <span style={{ fontWeight: bold ? 600 : 400 }}>{name}</span>
      <span className="row">
        <button className="btn" onClick={() => setEdit(name)}>Đổi tên</button>
        <button className="btn danger" onClick={() => run(() => deleteCategory(secret, id))}>Xóa</button>
      </span>
    </div>
  )
}
