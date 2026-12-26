import { useEffect, useRef } from 'react'

// A panel over the page. Closes with Done, Escape, a press outside it, or a press on an empty part of the panel.
export default function Popup({ onClose, label, children }) {
  const panel = useRef(null)
  useEffect(() => { const k = e => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  const down = useRef(null)
  function press(e) {
    if (e.target !== down.current) return                               // a drag or text selection, not a press
    if (e.target === e.currentTarget) return onClose()
    if (!panel.current?.contains(e.target) || window.getSelection?.()?.toString()) return
    if (e.target.closest('button, a, input, select, textarea, label, video, img, [role=button], [role=dialog] [role=dialog]')) return
    for (let n = e.target; n && n !== panel.current; n = n.parentElement) if (getComputedStyle(n).position === 'fixed') return   // something opened on top
    onClose()
  }
  return (
    <div onPointerDown={e => { down.current = e.target }} onClick={press} style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.6)', overflowY: 'auto', padding: '12px 12px 90px' }}>
      <div ref={panel} role="dialog" aria-label={label} style={{ maxWidth: 640, margin: '4vh auto 0' }}>{children}</div>
    </div>
  )
}
