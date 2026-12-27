import { Check, Copy, Download, Pencil, QrCode, Trash2, Upload } from 'lucide-react'
import QRCode from 'qrcode'
import { useRef, useState } from 'react'
import {
  addCategory,
  addMember,
  deleteCategory,
  deleteMember,
  importGroupJson,
  renameCategory,
  renameGroup,
  renameMember,
  updateMemberQr,
} from '../api'
import QrCropModal from '../components/QrCropModal'
import { toCsv, toJson } from '../lib/export'
import { parseImportJson, type ImportPreview } from '../lib/importJson'
import { isValidQrDataUrl } from '../lib/qrImage'
import { buildVietQrPayload, extractVietQrInfo, findBankByBin, VIETNAM_BANKS } from '../lib/vietqr'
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

export default function Manage({ secret, data, reload, onToast }: ScreenProps) {
  const [groupName, setGroupName] = useState(data.name)
  const [editingGroup, setEditingGroup] = useState(false)
  const [member, setMember] = useState('')
  const [cat, setCat] = useState('')
  const [parent, setParent] = useState('')
  const [err, setErr] = useState('')
  const [confirmDel, setConfirmDel] = useState<{ kind: 'member' | 'category'; id: string; label: string } | null>(null)
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null)
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge')
  const [importBusy, setImportBusy] = useState(false)
  const importInputRef = useRef<HTMLInputElement>(null)

  const run = async (f: () => Promise<unknown>, toastMsg?: string) => {
    setErr('')
    try {
      await f()
      await reload()
      if (toastMsg) onToast(toastMsg)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const parents = data.categories.filter((c) => !c.parentId)
  const dup = (list: { name: string }[], n: string) =>
    list.some((x) => x.name.trim().toLowerCase() === n.trim().toLowerCase())
  const add = (list: { name: string }[], n: string, f: () => Promise<unknown>, toastMsg: string) => {
    if (dup(list, n)) return setErr(`“${n.trim()}” đã tồn tại.`)
    void run(f, toastMsg)
  }

  const baseUrl = `${location.origin}${location.pathname}`
  const editUrl = `${baseUrl}#/g/${secret}`
  const viewUrl = data.viewSecret ? `${baseUrl}#/v/${data.viewSecret}` : ''

  async function copyLink(url: string, label: string) {
    try {
      await navigator.clipboard.writeText(url)
      onToast(label)
    } catch {
      alert(url)
    }
  }

  async function onPickImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setErr('')
    try {
      const text = await file.text()
      const preview = parseImportJson(text)
      setImportPreview(preview)
      setImportMode('merge')
    } catch (error) {
      setErr((error as Error).message)
    }
  }

  async function confirmImport() {
    if (!importPreview || importBusy) return
    setImportBusy(true); setErr('')
    try {
      const res = await importGroupJson(secret, importPreview.payload, importMode, data.viewSecret)
      setImportPreview(null)
      await reload()
      onToast(`Đã nhập ${res.membersAdded} thành viên, ${res.categoriesAdded} loại chi, ${res.transactionsAdded} giao dịch.`)
    } catch (error) {
      setErr((error as Error).message)
    } finally {
      setImportBusy(false)
    }
  }

  return (
    <div style={{ maxWidth: 680, display: 'grid', gap: 20 }}>
      {err && <div className="err" role="alert">{err}</div>}

      {/* Group Settings */}
      <section className="card">
        <h2>Thông tin nhóm</h2>
        {editingGroup ? (
          <form
            className="row"
            style={{ marginBottom: 10 }}
            onSubmit={(e) => {
              e.preventDefault()
              if (!groupName.trim()) return
              void run(async () => {
                await renameGroup(secret, groupName, data.viewSecret)
                setEditingGroup(false)
              }, 'Đã đổi tên nhóm.')
            }}
          >
            <input
              aria-label="Tên nhóm mới"
              value={groupName}
              maxLength={100}
              onChange={(e) => setGroupName(e.target.value)}
              style={{ flex: 1, minWidth: 160 }}
            />
            <button className="btn sm primary" disabled={!groupName.trim()}>Lưu</button>
            <button type="button" className="btn sm" onClick={() => { setGroupName(data.name); setEditingGroup(false) }}>Hủy</button>
          </form>
        ) : (
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <b>{data.name}</b>
            <button type="button" className="btn sm" onClick={() => { setGroupName(data.name); setEditingGroup(true) }}>
              <Pencil size={14} />Đổi tên nhóm
            </button>
          </div>
        )}
        <div className="row">
          <button type="button" className="btn sm" onClick={() => copyLink(editUrl, 'Đã chép link chỉnh sửa')}>
            <Copy size={14} />Chép link chỉnh sửa
          </button>
          {viewUrl && (
            <button type="button" className="btn sm" onClick={() => copyLink(viewUrl, 'Đã chép link chỉ xem')}>
              <Copy size={14} />Chép link chỉ xem
            </button>
          )}
        </div>
      </section>

      {/* Members */}
      <section>
        <h2>Thành viên ({data.members.length})</h2>
        {data.members.length === 0 && <p className="empty">Chưa có thành viên. Thêm người đầu tiên bên dưới.</p>}
        <div className="list">
          {data.members.map((m) => (
            <MemberRow
              key={m.id}
              m={m}
              secret={secret}
              viewSecret={data.viewSecret}
              siblings={data.members.map((x) => x.name)}
              run={run}
              onRequestDelete={() => setConfirmDel({ kind: 'member', id: m.id, label: m.name })}
            />
          ))}
        </div>
        <form
          className="row"
          style={{ marginTop: 10 }}
          onSubmit={(e) => {
            e.preventDefault()
            if (member.trim()) {
              add(data.members, member, async () => { await addMember(secret, member, data.viewSecret); setMember('') }, 'Đã thêm thành viên.')
            }
          }}
        >
          <input
            aria-label="Tên thành viên"
            style={{ flex: 1 }}
            value={member}
            maxLength={60}
            onChange={(e) => setMember(e.target.value)}
            placeholder="Tên thành viên mới"
          />
          <button className="btn primary" disabled={!member.trim()}>Thêm</button>
        </form>
      </section>

      {/* Categories */}
      <section>
        <h2>Loại chi ({data.categories.length})</h2>
        {data.categories.length === 0 && <p className="empty">Chưa có loại chi. Bạn tự thêm loại cha và loại con theo ý mình.</p>}
        <div className="list">
          {parents.map((p) => (
            <div key={p.id} style={{ display: 'block' }}>
              <CatRow
                id={p.id}
                name={p.name}
                parentId={null}
                secret={secret}
                viewSecret={data.viewSecret}
                run={run}
                bold
                siblings={parents.map((x) => x.name)}
                onRequestDelete={() => setConfirmDel({ kind: 'category', id: p.id, label: p.name })}
              />
              {data.categories
                .filter((c) => c.parentId === p.id)
                .map((c) => (
                  <div key={c.id} style={{ paddingLeft: 18 }}>
                    <CatRow
                      id={c.id}
                      name={c.name}
                      parentId={p.id}
                      secret={secret}
                      viewSecret={data.viewSecret}
                      run={run}
                      siblings={data.categories.filter((x) => x.parentId === p.id).map((x) => x.name)}
                      onRequestDelete={() => setConfirmDel({ kind: 'category', id: c.id, label: c.name })}
                    />
                  </div>
                ))}
            </div>
          ))}
        </div>
        <form
          className="row"
          style={{ marginTop: 10 }}
          onSubmit={(e) => {
            e.preventDefault()
            if (cat.trim()) {
              add(
                data.categories.filter((c) => (c.parentId ?? '') === parent),
                cat,
                async () => { await addCategory(secret, cat, parent || null, data.viewSecret); setCat('') },
                'Đã thêm loại chi.'
              )
            }
          }}
        >
          <input
            aria-label="Tên loại chi"
            style={{ flex: 1, minWidth: 140 }}
            value={cat}
            maxLength={60}
            onChange={(e) => setCat(e.target.value)}
            placeholder="Tên loại chi mới"
          />
          <select aria-label="Loại cha" style={{ width: 'auto' }} value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">Loại cha (không có)</option>
            {parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn primary" disabled={!cat.trim()}>Thêm</button>
        </form>
      </section>

      {/* Backup & Restore */}
      <section className="card">
        <h2>Sao lưu & khôi phục dữ liệu</h2>
        <div className="row">
          <button type="button" className="btn sm" onClick={() => downloadFile(`${data.name || 'circulardebt'}.csv`, toCsv(data), 'text/csv;charset=utf-8')}>
            <Download size={14} />Xuất CSV
          </button>
          <button type="button" className="btn sm" onClick={() => downloadFile(`${data.name || 'circulardebt'}.json`, toJson(data), 'application/json;charset=utf-8')}>
            <Download size={14} />Xuất JSON
          </button>
          <button type="button" className="btn sm" onClick={() => importInputRef.current?.click()}>
            <Upload size={14} />Nhập JSON
          </button>
          <input ref={importInputRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={onPickImportFile} />
        </div>
      </section>

      {/* Delete Confirmation Dialog */}
      {confirmDel && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => setConfirmDel(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <p>
              Xác nhận xóa {confirmDel.kind === 'member' ? 'thành viên' : 'loại chi'} <b>{confirmDel.label}</b>?
            </p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setConfirmDel(null)}>Hủy</button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  const target = confirmDel
                  setConfirmDel(null)
                  if (target.kind === 'member') {
                    void run(() => deleteMember(secret, target.id, data.viewSecret), `Đã xóa ${target.label}.`)
                  } else {
                    void run(() => deleteCategory(secret, target.id, data.viewSecret), `Đã xóa ${target.label}.`)
                  }
                }}
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import JSON Preview Dialog */}
      {importPreview && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => !importBusy && setImportPreview(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>Xem trước nhập JSON</h2>
            <div className="card" style={{ marginBottom: 12, fontSize: 13 }}>
              <div><b>Nhóm:</b> {importPreview.groupName}</div>
              <div><b>Thành viên:</b> {importPreview.members.length}</div>
              <div><b>Loại chi:</b> {importPreview.categories.length}</div>
              <div><b>Giao dịch:</b> {importPreview.transactions.length}</div>
            </div>

            <div className="seg" style={{ marginBottom: 10 }}>
              <button type="button" className={importMode === 'merge' ? 'on' : ''} onClick={() => setImportMode('merge')}>
                Gộp thêm vào nhóm
              </button>
              <button type="button" className={importMode === 'replace' ? 'on' : ''} onClick={() => setImportMode('replace')}>
                Ghi đè toàn bộ
              </button>
            </div>

            {importMode === 'replace' && (
              <div className="callout danger">
                <div className="callout-body">
                  <b>Cảnh báo:</b> Chế độ ghi đè sẽ xóa sạch thành viên, loại chi và giao dịch hiện có trước khi nạp tệp JSON này.
                </div>
              </div>
            )}

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" disabled={importBusy} onClick={() => setImportPreview(null)}>Hủy</button>
              <button type="button" className="btn primary" disabled={importBusy} onClick={confirmImport}>
                <Check size={15} />{importBusy ? 'Đang nhập…' : 'Xác nhận nhập'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function MemberRow({
  m,
  secret,
  viewSecret,
  siblings,
  run,
  onRequestDelete,
}: {
  m: Member
  secret: string
  viewSecret?: string
  siblings: string[]
  run: (f: () => Promise<unknown>, toastMsg?: string) => Promise<void>
  onRequestDelete: () => void
}) {
  const [openQr, setOpenQr] = useState(false)
  const [qrTab, setQrTab] = useState<'upload' | 'bank'>('upload')
  const [cropFile, setCropFile] = useState<File | null>(null)
  const [editName, setEditName] = useState<string | null>(null)
  const existingVietInfo = extractVietQrInfo(m.qrPayload)
  const [bankBin, setBankBin] = useState(existingVietInfo?.bankBin ?? VIETNAM_BANKS[0].bin)
  const [accountNo, setAccountNo] = useState(existingVietInfo?.accountNo ?? '')
  const [bankBusy, setBankBusy] = useState(false)
  const hasQr = isValidQrDataUrl(m.qrImage)
  const hasVietQr = !!existingVietInfo
  const bankInfo = existingVietInfo ? findBankByBin(existingVietInfo.bankBin) : undefined

  const okName =
    editName !== null &&
    editName.trim() !== '' &&
    !siblings.some((s) => s.trim().toLowerCase() === editName.trim().toLowerCase() && s !== m.name)

  if (editName !== null) {
    return (
      <form
        className="row"
        style={{ padding: '8px 0' }}
        onSubmit={(e) => {
          e.preventDefault()
          if (okName) {
            void run(() => renameMember(secret, m.id, editName, viewSecret), 'Đã đổi tên thành viên.')
            setEditName(null)
          }
        }}
      >
        <input
          aria-label="Tên mới"
          autoFocus
          style={{ flex: 1, minWidth: 120 }}
          value={editName}
          maxLength={60}
          onChange={(e) => setEditName(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setEditName(null)}
        />
        <button className="btn sm primary" disabled={!okName}>Lưu</button>
        <button type="button" className="btn sm" onClick={() => setEditName(null)}>Hủy</button>
      </form>
    )
  }

  return (
    <div style={{ display: 'block' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <span>{m.name}</span>
          {(hasQr || hasVietQr) && (
            <div className="muted">
              {hasVietQr
                ? `VietQR động · ${bankInfo?.shortName ?? existingVietInfo!.bankBin} · ${existingVietInfo!.accountNo}`
                : 'Đã có ảnh QR'}
            </div>
          )}
        </div>
        <span className="row">
          <button type="button" className="btn sm" onClick={() => setEditName(m.name)} aria-label="Đổi tên">
            <Pencil size={14} />
          </button>
          <button type="button" className="btn sm" onClick={() => setOpenQr(!openQr)}>
            <QrCode size={14} />Ảnh QR
          </button>
          <button type="button" className="btn sm danger" onClick={onRequestDelete} aria-label="Xóa">
            <Trash2 size={14} />
          </button>
        </span>
      </div>

      {openQr && (
        <div className="card" style={{ marginTop: 8 }}>
          {hasQr && (
            <img
              src={m.qrImage!}
              alt={`QR ${m.name}`}
              style={{ display: 'block', maxWidth: 180, width: '100%', margin: '0 auto 10px', borderRadius: 6, background: '#fff' }}
            />
          )}

          <div className="seg" style={{ marginBottom: 10 }}>
            <button type="button" className={qrTab === 'upload' ? 'on' : ''} onClick={() => setQrTab('upload')}>
              Tải ảnh QR
            </button>
            <button type="button" className={qrTab === 'bank' ? 'on' : ''} onClick={() => setQrTab('bank')}>
              Nhập Ngân hàng & STK
            </button>
          </div>

          {qrTab === 'upload' ? (
            <div className="field">
              <label htmlFor={`qr-${m.id}`}>{hasQr ? 'Thay ảnh QR ngân hàng (tự nhận diện VietQR & cắt gọn)' : 'Tải ảnh QR ngân hàng (tự nhận diện VietQR & cắt gọn)'}</label>
              <input
                id={`qr-${m.id}`}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) setCropFile(file)
                }}
              />
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor={`bank-${m.id}`}>Ngân hàng</label>
                <select id={`bank-${m.id}`} value={bankBin} onChange={(e) => setBankBin(e.target.value)}>
                  {VIETNAM_BANKS.map((b) => (
                    <option key={b.bin} value={b.bin}>{b.shortName} ({b.bin})</option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor={`stk-${m.id}`}>Số tài khoản</label>
                <input
                  id={`stk-${m.id}`}
                  value={accountNo}
                  maxLength={32}
                  onChange={(e) => setAccountNo(e.target.value.replace(/[^A-Za-z0-9]/g, ''))}
                  placeholder="VD: 0123456789"
                />
              </div>
              <button
                type="button"
                className="btn sm primary"
                disabled={bankBusy || accountNo.trim().length < 3}
                onClick={async () => {
                  setBankBusy(true)
                  try {
                    const payload = buildVietQrPayload({ bankBin, accountNo: accountNo.trim() })
                    const dataUrl = await QRCode.toDataURL(payload, { width: 320, margin: 2 })
                    await run(async () => {
                      await updateMemberQr(secret, m.id, dataUrl, payload, viewSecret)
                      setOpenQr(false)
                    }, 'Đã lưu VietQR động.')
                  } finally {
                    setBankBusy(false)
                  }
                }}
              >
                <Check size={14} />{bankBusy ? 'Đang tạo…' : 'Lưu VietQR động'}
              </button>
            </div>
          )}

          <div className="row">
            {(hasQr || hasVietQr) && (
              <button
                type="button"
                className="btn sm danger"
                onClick={() => run(async () => { await updateMemberQr(secret, m.id, null, null, viewSecret); setOpenQr(false) }, 'Đã xóa mã QR.')}
              >
                Xóa mã QR
              </button>
            )}
            <button type="button" className="btn sm" onClick={() => setOpenQr(false)}>Đóng</button>
          </div>
        </div>
      )}

      {cropFile && (
        <QrCropModal
          file={cropFile}
          memberName={m.name}
          onCancel={() => setCropFile(null)}
          onSave={async (dataUrl, qrPayload) => {
            await run(async () => {
              await updateMemberQr(secret, m.id, dataUrl, qrPayload, viewSecret)
              setCropFile(null)
              setOpenQr(false)
            }, qrPayload ? 'Đã lưu ảnh QR & nhận diện VietQR động.' : 'Đã lưu ảnh QR.')
          }}
        />
      )}
    </div>
  )
}

function CatRow({
  id,
  name,
  parentId,
  secret,
  viewSecret,
  run,
  bold,
  siblings,
  onRequestDelete,
}: {
  id: string
  name: string
  parentId: string | null
  secret: string
  viewSecret?: string
  run: (f: () => Promise<unknown>, toastMsg?: string) => Promise<void>
  bold?: boolean
  siblings: string[]
  onRequestDelete: () => void
}) {
  const [edit, setEdit] = useState<string | null>(null)
  const ok = edit !== null && edit.trim() !== '' && !siblings.some((s) => s.trim().toLowerCase() === edit.trim().toLowerCase() && s !== name)

  if (edit !== null) {
    return (
      <form
        className="row"
        style={{ padding: '8px 0' }}
        onSubmit={(e) => {
          e.preventDefault()
          if (ok) {
            void run(() => renameCategory(secret, id, edit, parentId, viewSecret), 'Đã đổi tên loại chi.')
            setEdit(null)
          }
        }}
      >
        <input
          aria-label="Tên mới"
          autoFocus
          style={{ flex: 1, minWidth: 120 }}
          value={edit}
          maxLength={60}
          onChange={(e) => setEdit(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setEdit(null)}
        />
        <button className="btn sm primary" disabled={!ok}>Lưu</button>
        <button type="button" className="btn sm" onClick={() => setEdit(null)}>Hủy</button>
      </form>
    )
  }

  return (
    <div className="row" style={{ justifyContent: 'space-between', padding: '8px 0' }}>
      <span style={{ fontWeight: bold ? 600 : 400 }}>{name}</span>
      <span className="row">
        <button type="button" className="btn sm" onClick={() => setEdit(name)} aria-label="Đổi tên"><Pencil size={14} /></button>
        <button type="button" className="btn sm danger" onClick={onRequestDelete} aria-label="Xóa"><Trash2 size={14} /></button>
      </span>
    </div>
  )
}
