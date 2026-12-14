import { useState } from 'react'

export default function ThemeToggle() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')
  const flip = () => {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    setDark(!dark)
    try { localStorage.setItem('cd:theme', next) } catch { /* storage blocked: theme just won't persist */ }
  }
  return <button className="btn" onClick={flip} aria-label={dark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}>{dark ? 'Nền sáng' : 'Nền tối'}</button>
}
