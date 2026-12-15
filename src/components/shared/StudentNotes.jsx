import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import { toLocalISO } from '../../lib/attendanceDays.js'

// 📝 Notes about a student (from the register, or the report screen). Each note can be shown in
// or hidden from their progress report. from/to (optional) = only notes in the report's period.
const fmt = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

export function StudentNotesList({ studentId, firstName, from, to, onChange, compact = false }) {
  const { profile } = useAuth()
  const [notes, setNotes] = useState(null)
  const [text, setText] = useState('')
  const [inReport, setInReport] = useState(true)
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  async function load() {
    let q = supabase.from('student_notes').select('*').eq('student_id', studentId).order('note_date', { ascending: false }).order('created_at', { ascending: false })
    if (from) q = q.gte('note_date', from)
    if (to) q = q.lte('note_date', to)
    const { data, error } = await q
    if (error) { setErr(/student_notes/.test(error.message) ? 'Run supabase_student_notes.sql first (Supabase → SQL Editor).' : error.message); setNotes([]); return }
    setNotes(data || [])
  }
  useEffect(() => { load() }, [studentId, from, to])   // eslint-disable-line react-hooks/exhaustive-deps

  async function add() {
    const t = text.trim(); if (!t) return
    setSaving(true)
    const by = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || null
    const { error } = await supabase.from('student_notes').insert({ student_id: studentId, note: t, note_date: toLocalISO(new Date()), in_report: inReport, author_name: by, author_member_id: profile?.id || null })
    setSaving(false)
    if (error) { setErr(error.message); return }
    setText(''); setErr(''); await load(); onChange?.()
  }
  async function toggle(n) {
    setNotes(ns => ns.map(x => x.id === n.id ? { ...x, in_report: !x.in_report } : x))
    const { error } = await supabase.from('student_notes').update({ in_report: !n.in_report }).eq('id', n.id)
    if (error) { setErr(error.message); load() } else onChange?.()
  }
  async function remove(n) {
    if (!confirm('Delete this note?')) return
    const { error } = await supabase.from('student_notes').delete().eq('id', n.id)
    if (error) setErr(error.message); else { await load(); onChange?.() }
  }

  return (
    <div className="sn">
      <textarea rows={compact ? 2 : 3} value={text} onChange={e => setText(e.target.value)} placeholder={`Add a note about ${firstName || 'them'}…`} />
      <div className="sn-addrow">
        <label><input type="checkbox" checked={inReport} onChange={e => setInReport(e.target.checked)} /> Show in their report</label>
        <button type="button" className="btn btn-sm btn-primary" disabled={!text.trim() || saving} onClick={add}>{saving ? 'Saving…' : 'Add note'}</button>
      </div>
      {err && <div className="sn-err">{err}</div>}
      {notes === null ? <div className="sn-empty">Loading…</div> : notes.length === 0 ? <div className="sn-empty">No notes{from ? ' in this period' : ' yet'}.</div> : (
        <div className="sn-list">
          {notes.map(n => (
            <div key={n.id} className={`sn-item${n.in_report ? '' : ' off'}`}>
              <div className="sn-meta">{fmt(n.note_date)}{n.author_name ? ` · ${n.author_name}` : ''}</div>
              <div className="sn-text">{n.note}</div>
              <div className="sn-acts">
                <button type="button" className={`sn-tog${n.in_report ? ' on' : ''}`} onClick={() => toggle(n)}>{n.in_report ? '✓ In report' : 'Hidden from report'}</button>
                <button type="button" className="sn-del" onClick={() => remove(n)} aria-label="Delete note">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function StudentNotesModal({ student, onClose }) {
  const first = student?.members?.first_name || ''
  return (
    <div className="sn-back" onClick={onClose}>
      <div className="sn-sheet" onClick={e => e.stopPropagation()}>
        <div className="sn-head"><b>📝 Notes · {first} {student?.members?.last_name || ''}</b><button type="button" className="btn btn-sm" onClick={onClose}>✕</button></div>
        <StudentNotesList studentId={student.id} firstName={first} />
      </div>
    </div>
  )
}
