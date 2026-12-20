// ⏱ one uniform way to type a time: minutes : seconds (Dec 2026). Saved as "m:ss" (e.g. "6:05",
// "0:42.5"), so every run / circuit / hold time is stored the same way and can be compared.
// An old plain number (from before) shows in the seconds box if under 60, otherwise as minutes.
export const toSecs = v => {
  if (v == null || v === '') return null
  const s = String(v).trim()
  if (s.includes(':')) { const p = s.split(':').map(x => parseFloat(x)); if (p.some(isNaN)) return null; return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1] }
  const n = parseFloat(s); return isNaN(n) ? null : n
}
export const fmtSecs = sec => {
  if (sec == null) return ''
  const m = Math.floor(sec / 60), s = Math.round((sec - m * 60) * 10) / 10
  return `${m}:${s < 10 ? '0' : ''}${s}`
}
export default function MinSecInput({ value, onChange }) {
  const str = String(value ?? '')
  const [mm, ss] = str.includes(':') ? str.split(':') : (str === '' ? ['', ''] : (parseFloat(str) < 60 ? ['0', str] : [str, '00']))
  const box = { width: 46, padding: '4px 6px', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: 13, background: 'var(--bg-secondary)', color: 'var(--text)', fontFamily: 'var(--font-sans)', textAlign: 'center' }
  const set = (m, s) => {
    m = String(m ?? '').replace(/[^\d]/g, ''); s = String(s ?? '').replace(/[^\d.]/g, '')
    if (m === '' && s === '') return onChange('')
    const sn = parseFloat(s)
    onChange(`${m === '' ? '0' : String(parseInt(m, 10))}:${s === '' ? '00' : (sn < 10 && !s.startsWith('0') ? '0' + s : s)}`)
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
      <input type="number" inputMode="numeric" min="0" value={mm} placeholder="min" onChange={e => set(e.target.value, ss)} style={box} />
      <b style={{ color: 'var(--text-tertiary)' }}>:</b>
      <input type="number" inputMode="decimal" min="0" max="59.9" step="0.1" value={ss} placeholder="sec" onChange={e => set(mm, e.target.value.length > 4 ? e.target.value.slice(0, 4) : e.target.value)} style={box} />
    </span>
  )
}
