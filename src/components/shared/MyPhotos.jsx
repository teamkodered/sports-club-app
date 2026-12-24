import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// 📸 Athlete app: Library photos an admin has shared with THIS athlete (only they are tagged in them).
// View only. The database decides the list, and the server re-checks it for every picture it sends.
const fmt = d => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
async function ask(body) {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch('/.netlify/functions/dropbox-api', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Could not load')
  return j
}
const noSave = { onContextMenu: e => e.preventDefault(), draggable: false }

export default function MyPhotos({ studentId }) {
  const [rows, setRows] = useState([])
  const [open, setOpen] = useState(false)
  const [thumbs, setThumbs] = useState({})
  const [at, setAt] = useState(null)          // index of the photo showing full size
  const [big, setBig] = useState({})
  const asked = useRef(new Set())
  useEffect(() => {
    if (!studentId) return
    supabase.rpc('kc_my_photos', { p_student: studentId }).then(({ data, error }) => setRows(error ? [] : data || []))
  }, [studentId])
  useEffect(() => {
    if (!open) return
    const need = rows.map(r => r.id).filter(id => !asked.current.has(id))
    need.forEach(id => asked.current.add(id))
    for (let i = 0; i < need.length; i += 25)
      ask({ action: 'my_photo_thumbs', student_id: studentId, ids: need.slice(i, i + 25) }).then(r => setThumbs(t => ({ ...t, ...r.thumbs }))).catch(() => {})
  }, [open, rows])
  const cur = at === null ? null : rows[at]
  useEffect(() => {
    if (!cur || big[cur.id]) return
    ask({ action: 'my_photo', student_id: studentId, id: cur.id }).then(r => setBig(b => ({ ...b, [cur.id]: { src: r.dataUrl } })))
      .catch(e => setBig(b => ({ ...b, [cur.id]: { error: e.message } })))
  }, [cur?.id])
  if (!rows.length) return null
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ all: 'unset', cursor: 'pointer', display: 'flex', width: '100%', minHeight: 32, alignItems: 'center', gap: 8 }}>
        <b style={{ flex: 1, fontSize: 14 }}>📸 My photos</b>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{rows.length} photo{rows.length === 1 ? '' : 's'} {open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 6, marginTop: 10 }}>
          {rows.map((r, i) => (
            <button key={r.id} type="button" onClick={() => setAt(i)} aria-label={`Open photo ${r.event_name || ''} ${fmt(r.taken_at)}`}
              style={{ all: 'unset', cursor: 'pointer', aspectRatio: '1', borderRadius: 8, overflow: 'hidden', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>
              {thumbs[r.id] ? <img src={thumbs[r.id]} alt="" {...noSave} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '🖼'}
            </button>
          ))}
        </div>
      )}
      {cur && (
        <div role="dialog" aria-label="Photo" onClick={() => setAt(null)} style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.94)', display: 'flex', flexDirection: 'column', padding: 'calc(12px + env(safe-area-inset-top, 0px)) 12px calc(12px + env(safe-area-inset-bottom, 0px))' }}>
          <div onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fff' }}>
            <div style={{ flex: 1, fontSize: 14 }}>{[fmt(cur.taken_at), cur.event_name].filter(Boolean).join(' · ')}</div>
            <button type="button" className="btn" aria-label="Close" onClick={() => setAt(null)}>✕</button>
          </div>
          <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '10px 0', color: '#fff' }}>
            {big[cur.id]?.error ? big[cur.id].error
              : (big[cur.id]?.src || thumbs[cur.id]) ? <img src={big[cur.id]?.src || thumbs[cur.id]} alt="" {...noSave} onClick={e => e.stopPropagation()} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', WebkitTouchCallout: 'none' }} />
              : 'Loading…'}
          </div>
          {rows.length > 1 && (
            <div onClick={e => e.stopPropagation()} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 13 }}>
              <button type="button" className="btn" disabled={at === 0} onClick={() => setAt(at - 1)}>◀ Newer</button>
              {at + 1} of {rows.length}
              <button type="button" className="btn" disabled={at === rows.length - 1} onClick={() => setAt(at + 1)}>Older ▶</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
