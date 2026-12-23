import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../../lib/supabase.js'
import { askAssignmentDates, insertAssignment, endAssignment, isPastAssignment, sortByDayTime } from '../../lib/classAssignments.jsx'

// 🗓 An athlete's timetable in a pop-up (Reports) -- same as Assigned sessions on their profile:
// add a class (with start date), remove one (ends it, can be backdated), and 🔗 link either/or sessions.
export default function TimetableEditor({ studentId, name, onClose, onChanged }) {
  const [rows, setRows] = useState(null), [classes, setClasses] = useState([]), [pairs, setPairs] = useState([])
  const [adding, setAdding] = useState(''), [busy, setBusy] = useState(false), [linkSel, setLinkSel] = useState(null)
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    supabase.from('student_class_assignments').select('*, classes(*)').eq('student_id', studentId).then(({ data }) => setRows(data || []))
    supabase.from('classes').select('id, name, day_of_week, start_time, end_time, discipline, active').eq('active', true).order('day_of_week').then(({ data }) => setClasses(data || []))
    supabase.from('athlete_profiles').select('session_pairs').eq('student_id', studentId).maybeSingle().then(({ data }) => setPairs(Array.isArray(data?.session_pairs) ? data.session_pairs : []))
  }, [studentId])
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o } }, [])
  const current = useMemo(() => sortByDayTime((rows || []).filter(a => a.classes && !isPastAssignment(a))), [rows])
  const label = c => `${String(c.day_of_week || '').slice(0, 3)} ${c.start_time?.slice(0, 5) || ''} ${c.name}`
  const grpOf = cid => pairs.find(g => g.includes(cid))

  async function add() {
    const c = classes.find(x => x.id === adding); if (!c) return
    const dates = await askAssignmentDates({ mode: 'add', label: label(c) }); if (!dates) return
    setBusy(true)
    const { data, error } = await insertAssignment({ student_id: studentId, class_id: c.id, ...dates }, '*, classes(*)')
    setBusy(false)
    if (error) { alert('Error adding class: ' + error.message); return }
    setRows(r => [...(r || []), data]); setAdding(''); setDirty(true)
  }
  async function remove(a) {
    const d = await askAssignmentDates({ mode: 'remove', label: label(a.classes) }); if (!d) return
    const { error } = await endAssignment(a.id, d.end_date)
    if (error) { alert('Error removing class: ' + error.message); return }
    setRows(r => r.map(x => x.id === a.id ? { ...x, end_date: d.end_date } : x)); setDirty(true)
  }
  async function savePairs(next) {
    setPairs(next); setDirty(true)
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: studentId, session_pairs: next }, { onConflict: 'student_id' })
    if (error) alert('Could not save the link: ' + error.message)
  }
  function tapLink(cid) {
    if (linkSel == null) return
    setLinkSel(l => l.includes(cid) ? l.filter(x => x !== cid) : [...l, cid])
  }
  const close = () => { if (dirty) onChanged?.(); onClose?.() }
  const btn = { padding: '6px 12px', borderRadius: 8, border: '1px solid #3A4148', background: '#1B1F24', color: '#F2F2F2', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`${name} timetable`} onClick={close}
      style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '88vh', overflowY: 'auto', background: '#14181C', border: '1px solid #2A3138', borderRadius: 14, padding: 14, color: '#F2F2F2' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <b style={{ flex: 1, fontSize: 16 }}>🗓 {name} -- timetable</b>
          <button type="button" style={btn} onClick={close}>✓ Done</button>
        </div>
        {rows == null ? <div style={{ color: '#9A9A9A' }}>Loading…</div> : <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
            {linkSel == null
              ? <button type="button" style={{ ...btn, borderColor: '#E6B800', color: '#E6B800' }} onClick={() => setLinkSel([])}>🔗 Link sessions</button>
              : <>
                  <span style={{ fontSize: 12, color: '#E6B800', flex: 1 }}>{linkSel.length < 2 ? `Tap the either/or sessions (${linkSel.length} picked)` : `${linkSel.length} picked -- they'll count as one`}</span>
                  <button type="button" disabled={linkSel.length < 2} style={{ ...btn, background: '#E6B800', color: '#0A0A0A', borderColor: '#E6B800', opacity: linkSel.length < 2 ? 0.5 : 1 }}
                    onClick={() => { savePairs([...pairs.map(g => g.filter(c => !linkSel.includes(c))).filter(g => g.length >= 2), linkSel]); setLinkSel(null) }}>✓ Link</button>
                  <button type="button" style={btn} onClick={() => setLinkSel(null)}>Cancel</button>
                </>}
          </div>
          {!current.length && <div style={{ color: '#9A9A9A', fontSize: 13, marginBottom: 8 }}>Nothing on their timetable.</div>}
          {current.map(a => {
            const g = grpOf(a.class_id), picked = linkSel?.includes(a.class_id)
            return (
              <div key={a.id} onClick={() => tapLink(a.class_id)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', marginBottom: 6, borderRadius: 8, cursor: linkSel ? 'pointer' : 'default',
                  border: `${picked ? 2 : 1}px solid ${picked || g ? '#E6B800' : '#2A3138'}`, background: picked ? '#E6B80022' : 'transparent' }}>
                <span style={{ flex: 1, fontSize: 14 }}>{g ? '🔗 ' : ''}<b>{a.classes.name}</b> <span style={{ color: '#9A9A9A' }}>· {a.classes.day_of_week} {a.classes.start_time?.slice(0, 5) || ''}</span></span>
                {g && !linkSel && <button type="button" style={{ ...btn, padding: '4px 8px', fontSize: 11 }} onClick={() => savePairs(pairs.map(x => x.filter(c => c !== a.class_id)).filter(x => x.length >= 2))}>Unlink</button>}
                {!linkSel && <button type="button" style={btn} onClick={() => remove(a)}>Remove</button>}
              </div>
            )
          })}
          <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
            <select value={adding} onChange={e => setAdding(e.target.value)} style={{ flex: 1, minWidth: 0 }}>
              <option value="">+ Add a class…</option>
              {sortByDayTime(classes.filter(c => !current.some(a => a.class_id === c.id))).map(c => <option key={c.id} value={c.id}>{label(c)}</option>)}
            </select>
            <button type="button" style={{ ...btn, background: '#2F6BFF', borderColor: '#2F6BFF' }} disabled={!adding || busy} onClick={add}>{busy ? 'Adding…' : 'Add'}</button>
          </div>
          <div style={{ fontSize: 11, color: '#7A7A7A', marginTop: 8 }}>Removing ends the class from the date you pick (it can be backdated) -- past attendance stays. Changes save straight away.</div>
        </>}
      </div>
    </div>,
    document.body
  )
}
