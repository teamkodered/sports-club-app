import { useState } from 'react'

// A small round ? that shows its note when pressed.
export default function Help({ children, label = 'What’s this?' }) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" aria-label={label} aria-expanded={open} onClick={e => { e.stopPropagation(); setOpen(o => !o) }}
      style={{ width: 30, height: 30, flexShrink: 0, borderRadius: 15, border: '1px solid var(--border-strong)', background: open ? 'var(--bg-secondary)' : 'transparent', color: 'var(--text-secondary)', font: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: 0 }}>?</button>
    {open && <div style={{ flexBasis: '100%', fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>{children}</div>}
  </>
}
