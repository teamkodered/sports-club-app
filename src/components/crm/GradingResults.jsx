import { useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../../lib/supabase.js'

// ✓ Grading done (admin): everyone on that grading, Pass (default) / Refer / Fail + note. Save:
//  pass  -> their belt becomes the belt they graded for (the last one for double grades), history line, request done
//  refer / fail -> belt unchanged, history line, request moves on to the next grading (still open)
const RES = [['pass', '✓ Pass', '#1D9E75'], ['refer', 'Refer', '#EF9F27'], ['fail', 'Fail', '#E24B4A']]
export default function GradingResults({ group, nextDate, byName, onClose, onDone }) {
  const rows = group.rows.filter(r => !r.completed_at)
  // approved requests start on Pass; ones never approved (didn't grade) start on Refer -> next grading
  const [res, setRes] = useState(() => Object.fromEntries(rows.map(r => [r.id, r.coach_approved ? 'pass' : 'refer'])))
  const [notes, setNotes] = useState({})
  const [busy, setBusy] = useState(false)
  const nameOf = r => r.students?.members ? `${r.students.members.first_name} ${r.students.members.last_name}` : (r.student_name || r.name || 'Student')
  const finalBelt = r => (r.beltsNeeded?.length ? r.beltsNeeded[r.beltsNeeded.length - 1] : r.grading_for)
  const n = k => rows.filter(r => res[r.id] === k).length

  async function save() {
    if (!confirm(`Save results: ${n('pass')} pass, ${n('refer')} refer, ${n('fail')} fail?\n\nPassed students' belts will be updated. Refer / fail move on to the next grading.`)) return
    setBusy(true)
    const now = new Date().toISOString(), gDate = rows.find(r => r.grading_date)?.grading_date || null
    // the next grading: only a date AFTER this one -- otherwise 'Next grading' (no date yet)
    const moveTo = nextDate && (!gDate || nextDate > gDate) ? nextDate : null
    const errors = []
    for (const r of rows) {
      const result = res[r.id], note = (notes[r.id] || '').trim() || null
      const toBelt = result === 'pass' ? finalBelt(r) : (r.current_belt || null)
      // history first (so it's never lost)
      const h = await supabase.from('grading_history').insert({ student_id: r.student_id || null, request_id: r.id, grading_date: gDate, from_belt: r.current_belt || null, to_belt: toBelt, result, note, recorded_by: byName })
      if (h.error) { errors.push(`${nameOf(r)}: ${h.error.message}`); continue }
      if (result === 'pass') {
        if (r.student_id) {
          const field = r.discipline === 'KRBA' ? 'krba_level' : 'pka_belt'
          const u = await supabase.from('students').update({ [field]: toBelt }).eq('id', r.student_id)
          if (u.error) errors.push(`${nameOf(r)} belt: ${u.error.message}`)
        }
        await supabase.from('grading_expressions').update({ result, result_note: note, completed_at: now, completed_by: byName }).eq('id', r.id)
      } else {
        // stays open, onto the next grading
        await supabase.from('grading_expressions').update({ result, result_note: note, grading_date: moveTo, grading_list: null, time_slot: null }).eq('id', r.id)
      }
    }
    // the date just done was also the 'next grading' date: clear it, so new requests go to 'Next grading' until a new date is set
    if (!moveTo && nextDate && gDate && nextDate <= gDate) await supabase.from('settings').upsert({ key: 'grading_next_date', value: '' }, { onConflict: 'key' })
    setBusy(false)
    if (errors.length) alert('Some didn\'t save:\n' + errors.join('\n') + (errors.some(e => /grading_history|result/.test(e)) ? '\n\n(Run supabase_grading_results.sql)' : ''))
    onDone()
  }

  return createPortal(
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 'calc(var(--kc-vh, 1vh) * 100)', zIndex: 700, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 10 }}>
      <div className="card" style={{ width: '100%', maxWidth: 560, maxHeight: 'calc(var(--kc-vh, 1vh) * 92)', display: 'flex', flexDirection: 'column', padding: 0 }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <b style={{ flex: 1, fontSize: 16 }}>✓ Results · {group.label}</b>
          <button className="btn btn-sm" onClick={onClose}>✕</button>
        </div>
        <div style={{ padding: '8px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>
          Approved students start on <b>Pass</b>, anyone not approved on <b>Refer</b> (moves to the next grading) -- change any that are wrong. <b>{n('pass')}</b> pass · <b>{n('refer')}</b> refer · <b>{n('fail')}</b> fail
        </div>
        <div style={{ overflowY: 'auto', padding: '0 16px', flex: 1 }}>
          {rows.map(r => (
            <div key={r.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ flex: '1 1 160px', minWidth: 0 }}><b>{nameOf(r)}</b><span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}> · {r.current_belt || '—'} → {(r.beltsNeeded?.length ? r.beltsNeeded.join(' + ') : r.grading_for)}</span></span>
                <span style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4 }}>
                  {RES.map(([k, l, c]) => (
                    <button key={k} type="button" onClick={() => setRes(x => ({ ...x, [r.id]: k }))}
                      style={{ minHeight: 36, padding: '0 10px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                        border: `1px solid ${res[r.id] === k ? c : 'var(--border)'}`, background: res[r.id] === k ? c + '22' : 'transparent', color: res[r.id] === k ? c : 'var(--text-secondary)' }}>{l}</button>
                  ))}
                </span>
              </div>
              {res[r.id] !== 'pass' && <input value={notes[r.id] || ''} onChange={e => setNotes(x => ({ ...x, [r.id]: e.target.value }))} placeholder="Note (what to work on) -- optional" style={{ width: '100%', marginTop: 6, fontSize: 13 }} />}
            </div>
          ))}
          {!rows.length && <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Everyone on this grading already has a result.</p>}
        </div>
        <div style={{ padding: 12, borderTop: '1px solid var(--border)', display: 'flex', gap: 8 }}>
          <button className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" style={{ flex: 2, justifyContent: 'center' }} disabled={busy || !rows.length} onClick={save}>{busy ? 'Saving…' : 'Save results'}</button>
        </div>
      </div>
    </div>, document.body)
}
