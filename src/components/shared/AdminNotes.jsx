import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import KcIcon from './KcIcon.jsx'

// Admin notes: set-up things waiting on an answer (a price, a decision) and pinned reminders. Admins only.
// One folded line at the top of the CRM -- deliberately no pop-up or phone notification.
const CHANGED = 'kc-admin-notes-changed'
const who = p => `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || 'Admin'

function useNotes(on) {
  const [notes, setNotes] = useState(null)
  useEffect(() => {
    if (!on) return
    let off = false
    const load = () => supabase.from('admin_notes').select('*').is('done_at', null).order('created_at').then(({ data, error }) => { if (!off) setNotes(error ? [] : data || []) })
    load()
    window.addEventListener(CHANGED, load)
    return () => { off = true; window.removeEventListener(CHANGED, load) }
  }, [on])
  return notes
}
async function change(query) {
  const { error } = await query
  if (error) { alert('Could not save: ' + error.message); return false }
  window.dispatchEvent(new Event(CHANGED))
  return true
}

function NoteRow({ n, profile }) {
  const [text, setText] = useState(null)   // typing an answer
  const save = async () => {
    const v = text.trim()
    if (await change(supabase.from('admin_notes').update({ answer: v || null, answered_by: v ? who(profile) : null, answered_at: v ? new Date().toISOString() : null }).eq('id', n.id))) setText(null)
  }
  return (
    <div style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}>
      <div style={{ fontWeight: 700, fontSize: 14 }}>{n.title}</div>
      {n.detail && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{n.detail}</div>}
      {n.answer && text === null && <div style={{ fontSize: 13, marginTop: 6, color: '#1D9E75' }}><b>{n.answer}</b> · {n.answered_by}, ready to send to IT</div>}
      {text !== null ? (
        <form style={{ display: 'flex', gap: 8, marginTop: 8 }} onSubmit={e => { e.preventDefault(); save() }}>
          <input autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="e.g. £29.99" style={{ flex: 1, minWidth: 0 }} aria-label={`Answer for ${n.title}`} />
          <button className="btn btn-sm btn-primary">Save</button>
          <button type="button" className="btn btn-sm" onClick={() => setText(null)}>Cancel</button>
        </form>
      ) : (
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button type="button" className="btn btn-sm" onClick={() => setText(n.answer || '')}>{n.answer ? 'Change answer' : 'Add answer'}</button>
          <button type="button" className="btn btn-sm" onClick={() => window.confirm(`Finished with "${n.title}"? It will come off the list.`) && change(supabase.from('admin_notes').update({ done_at: new Date().toISOString() }).eq('id', n.id))}>Done</button>
        </div>
      )}
    </div>
  )
}
const Reminder = ({ n }) => (
  <div style={{ display: 'flex', gap: 8, fontSize: 13, padding: 10, borderRadius: 10, background: 'var(--bg-secondary)', marginTop: 8 }}>
    <KcIcon name="note" size={16} /><span><b>{n.title}:</b> {n.detail}</span>
  </div>
)

export default function AdminNotesCard() {
  const { isAdmin, profile } = useAuth()
  const notes = useNotes(!!isAdmin)
  const [add, setAdd] = useState(null)   // { title, detail }
  const [open, setOpen] = useState(false)
  if (!isAdmin || !notes) return null
  const todo = notes.filter(n => !n.pinned)
  return (
    <div className="card" style={{ padding: 12, marginBottom: 12 }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, width: '100%', fontSize: 14 }}>
        <KcIcon name="clipboard" size={18} /><b>Set-up reminders</b>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-tertiary)' }}>{todo.length ? `${todo.length} to sort` : 'Nothing waiting'} {open ? '▲' : '▼'}</span>
      </button>
      {open && <>
      {notes.filter(n => n.pinned).map(n => <Reminder key={n.id} n={n} />)}
      <div style={{ marginTop: 10 }}>{todo.map(n => <NoteRow key={n.id} n={n} profile={profile} />)}</div>
      {add && (
        <form style={{ margin: '10px 0' }} onSubmit={async e => { e.preventDefault(); if (add.title.trim() && await change(supabase.from('admin_notes').insert({ title: add.title.trim(), detail: add.detail.trim() || null, created_by: who(profile) }))) setAdd(null) }}>
          <div className="field"><label>What's needed</label><input required value={add.title} onChange={e => setAdd(a => ({ ...a, title: e.target.value }))} placeholder="e.g. New item: Cimac hand wraps" /></div>
          <div className="field"><label>Details</label><textarea rows={3} value={add.detail} onChange={e => setAdd(a => ({ ...a, detail: e.target.value }))} placeholder="Price, sizes, colours, Cimac code" /></div>
          <button className="btn btn-sm btn-primary">Save note</button>
        </form>
      )}
      <button type="button" className="btn btn-sm" onClick={() => setAdd(a => a ? null : { title: '', detail: '' })}>{add ? 'Cancel' : '+ Add note'}</button>
      </>}
    </div>
  )
}
