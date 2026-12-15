import { useEffect, useState } from 'react'
import { createGroup } from './api'
import GroupPage from './screens/GroupPage'
import ThemeToggle from './ThemeToggle'
import './styles.css'

const parse = () => /^#\/g\/([\w-]+)$/.exec(location.hash)?.[1] ?? null

export default function App() {
  const [secret, setSecret] = useState(parse())
  useEffect(() => {
    const on = () => setSecret(parse())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return <div className="wrap">{secret ? <GroupPage key={secret} secret={secret} /> : <Home />}</div>
}

function Home() {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function create() {
    if (busy || !name.trim()) return
    setBusy(true)
    setErr('')
    try {
      const s = await createGroup(name)
      try { sessionStorage.setItem('cd:new:' + s, '1') } catch { /* storage blocked */ }
      location.hash = '#/g/' + s
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <div style={{ maxWidth: 420, margin: '15vh auto 0' }}>
      <div style={{ float: 'right' }}><ThemeToggle /></div>
      <h1>CircularDebt</h1>
      <p className="muted">Ghi chi tiêu và nợ chung của nhóm bạn qua một link, không cần tài khoản.</p>
      <div className="field"><label htmlFor="gn">Tên nhóm</label><input id="gn" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Nhóm Đà Lạt" /></div>
      {err && <div className="err">{err}</div>}
      <button className="btn primary" disabled={busy || !name.trim()} onClick={create}>Tạo nhóm mới</button>
    </div>
  )
}
