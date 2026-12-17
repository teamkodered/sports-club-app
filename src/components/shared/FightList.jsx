import { useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// A list of fight / sparring / training videos (Dec 2026) -- used in Media > Athletes (coach) and
// in the athlete app's Media. Newest first; press a column heading (Date / Title) to sort by it,
// press again to flip. ▶ on the left plays. Coaches: press and hold the title to rename it.

// The fight's own date when the title has one ("… - 12_08_2026 10_46_0", "20260703_140120"),
// else when it was added.
export function fightDate(item) {
  const t = String(item?.title || '')
  let m = t.match(/(\d{1,2})[ _.\-/](\d{1,2})[ _.\-/](20\d{2})/)
  if (m) { const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])); if (!isNaN(d)) return d }
  m = t.match(/(20\d{2})(\d{2})(\d{2})[_ ]\d{4,6}/)
  if (m) { const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); if (!isNaN(d)) return d }
  const u = item?.uploaded_at || item?.created_at
  return u ? new Date(u) : null
}

export default function FightList({ items, onPlay, canEdit = false, onRenamed, empty = 'Nothing here yet.' }) {
  const [sort, setSort] = useState({ by: 'date', dir: -1 })
  const [editing, setEditing] = useState(null)   // { id, text }
  const [titles, setTitles] = useState({})       // renamed here: id -> title
  const hold = useRef(null)

  const rows = useMemo(() => {
    const list = (items || []).map(i => ({ ...i, title: titles[i.id] ?? i.title, _date: fightDate(i) }))
    return list.sort((a, b) => sort.by === 'title'
      ? sort.dir * String(a.title).localeCompare(String(b.title), undefined, { numeric: true, sensitivity: 'base' })
      : sort.dir * ((a._date?.getTime() || 0) - (b._date?.getTime() || 0)) || String(a.title).localeCompare(String(b.title)))
  }, [items, sort, titles])

  const head = (by, label, flex) => (
    <button type="button" onClick={() => setSort(s => s.by === by ? { by, dir: -s.dir } : { by, dir: by === 'date' ? -1 : 1 })}
      style={{ all: 'unset', cursor: 'pointer', flex, fontSize: 11, fontWeight: 700, color: sort.by === by ? 'var(--text)' : 'var(--text-tertiary)', textAlign: by === 'date' ? 'right' : 'left', padding: '2px 0' }}>
      {label} {sort.by === by ? (sort.dir === 1 ? (by === 'date' ? '↑ oldest' : '↑ A–Z') : (by === 'date' ? '↓ newest' : '↓ Z–A')) : '↕'}
    </button>
  )

  const startHold = item => { if (!canEdit) return; clearTimeout(hold.current); hold.current = setTimeout(() => setEditing({ id: item.id, text: item.title }), 550) }
  const endHold = () => clearTimeout(hold.current)
  async function save() {
    const text = editing.text.trim()
    if (!text) return
    const { error } = await supabase.from('fight_footage').update({ title: text }).eq('id', editing.id)
    if (error) { alert("Couldn't rename: " + error.message); return }
    setTitles(t => ({ ...t, [editing.id]: text })); onRenamed?.(editing.id, text); setEditing(null)
  }

  if (!rows.length) return <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: 0 }}>{empty}</p>
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, padding: '0 4px 6px 58px' }}>{head('title', 'Title', 1)}{head('date', 'Date', '0 0 auto')}</div>
      {rows.map(item => (
        <div key={item.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 12px', marginBottom: 6, minHeight: 64 }}>
          <button type="button" onClick={() => onPlay(item)} aria-label={`Play ${item.title}`}
            style={{ width: 44, height: 44, borderRadius: 22, border: 'none', background: '#378ADD', color: '#fff', fontSize: 17, flexShrink: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingLeft: 3 }}>{item.link_url ? '🔗' : '▶'}</button>
          {editing?.id === item.id ? (
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <textarea autoFocus value={editing.text} onChange={e => setEditing(ed => ({ ...ed, text: e.target.value }))} rows={2}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save() } if (e.key === 'Escape') setEditing(null) }}
                style={{ width: '100%', fontSize: 15, padding: 6, resize: 'vertical' }} />
              <div style={{ display: 'flex', gap: 6 }}><button className="btn btn-sm btn-primary" onClick={save}>Save</button><button className="btn btn-sm" onClick={() => setEditing(null)}>Cancel</button></div>
            </div>
          ) : (
            <div onPointerDown={() => startHold(item)} onPointerUp={endHold} onPointerLeave={endHold} onPointerCancel={endHold}
              onContextMenu={e => { if (canEdit) e.preventDefault() }} title={canEdit ? 'Press and hold to rename' : undefined}
              style={{ flex: 1, minWidth: 0, userSelect: canEdit ? 'none' : 'auto', WebkitUserSelect: canEdit ? 'none' : 'auto', WebkitTouchCallout: 'none' }}>
              <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{item.title}{item.access_mode === 'coach_only' && canEdit ? ' 🔒' : ''}</div>
              {item.description && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>{item.description}</div>}
            </div>
          )}
          {editing?.id !== item.id && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', flexShrink: 0, textAlign: 'right' }}>{item._date ? item._date.toLocaleDateString('en-GB') : ''}</div>}
        </div>
      ))}
    </div>
  )
}
