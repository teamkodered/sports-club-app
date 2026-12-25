import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../hooks/useAuth.jsx'

// ✅ To-do list (admins). One press on the circle ticks an item, another press unticks it.
// Shown as a folded card on the CRM and as its own page in the menu.
const CHANGED = 'kc-todo-changed'
const who = p => `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || 'Admin'
const day = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export default function TodoList({ page = false }) {
  const { isAdmin, profile } = useAuth()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(page)
  const [showDone, setShowDone] = useState(false)
  const [text, setText] = useState('')
  const [edit, setEdit] = useState(null)          // { id, title, detail }
  const [saving, setSaving] = useState(false)

  const load = () => supabase.from('todo_items').select('*').order('created_at').then(({ data, error: e }) => { setError(e ? e.message : ''); setItems(data || []) })
  useEffect(() => {
    if (!isAdmin) return
    load()
    window.addEventListener(CHANGED, load)
    return () => window.removeEventListener(CHANGED, load)
  }, [isAdmin])
  if (!isAdmin || !items) return page && isAdmin ? <div style={{ padding: 16, color: 'var(--text-secondary)' }}>Loading…</div> : null

  // show it straight away; put it back if it didn't save
  async function patch(id, change) {
    const before = items
    setItems(l => l.map(i => i.id === id ? { ...i, ...change } : i))
    const { data, error: e } = await supabase.from('todo_items').update(change).eq('id', id).select('id')
    if (e || !data?.length) { setItems(before); alert('Not saved: ' + (e?.message || 'no permission')); return false }
    return true
  }
  const toggle = i => patch(i.id, i.done_at ? { done_at: null, done_by: null } : { done_at: new Date().toISOString(), done_by: who(profile) })
  async function add(e) {
    e.preventDefault()
    const title = text.trim()
    if (!title || saving) return
    setSaving(true)
    const { data, error: er } = await supabase.from('todo_items').insert({ title, created_by: who(profile) }).select()
    setSaving(false)
    if (er || !data?.length) return alert('Not saved: ' + (er?.message || 'no permission'))
    setItems(l => [...l, data[0]]); setText('')
  }
  async function saveEdit(e) {
    e.preventDefault()
    if (!edit.title.trim()) return
    if (await patch(edit.id, { title: edit.title.trim(), detail: edit.detail.trim() || null })) setEdit(null)
  }
  async function remove(i) {
    if (!window.confirm(`Delete "${i.title}" from the list?`)) return
    const { data, error: e } = await supabase.from('todo_items').delete().eq('id', i.id).select('id')
    if (e || !data?.length) return alert('Not deleted: ' + (e?.message || 'no permission'))
    setItems(l => l.filter(x => x.id !== i.id)); setEdit(null)
  }

  const todo = items.filter(i => !i.done_at)
  const done = items.filter(i => i.done_at).sort((a, b) => b.done_at.localeCompare(a.done_at))
  const row = i => (
    <div key={i.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', borderTop: '1px solid var(--border)' }}>
      <button type="button" role="checkbox" aria-checked={!!i.done_at} aria-label={i.title} onClick={() => toggle(i)}
        style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', width: 44, height: 44, margin: '-6px -6px -6px -8px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ width: 26, height: 26, boxSizing: 'border-box', borderRadius: 13, border: `2px solid ${i.done_at ? '#1D9E75' : 'var(--border-strong)'}`, background: i.done_at ? '#1D9E75' : 'transparent', color: '#fff', fontSize: 15, lineHeight: '22px', textAlign: 'center' }}>{i.done_at ? '✓' : ''}</span>
      </button>
      {edit?.id === i.id ? (
        <form onSubmit={saveEdit} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <input autoFocus aria-label="To do" value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} style={{ fontSize: 16 }} />
          <textarea aria-label="Details" rows={3} value={edit.detail} placeholder="Details (optional)" onChange={e => setEdit({ ...edit, detail: e.target.value })} style={{ fontSize: 16, resize: 'vertical' }} />
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm btn-primary">Save</button>
            <button type="button" className="btn btn-sm" onClick={() => setEdit(null)}>Cancel</button>
            <button type="button" className="btn btn-sm btn-danger" style={{ marginLeft: 'auto' }} onClick={() => remove(i)}>Delete</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setEdit({ id: i.id, title: i.title, detail: i.detail || '' })} title="Edit" style={{ all: 'unset', cursor: 'pointer', flex: 1, minWidth: 0, paddingTop: 3 }}>
          <div style={{ fontSize: 15, fontWeight: 600, overflowWrap: 'anywhere', textDecoration: i.done_at ? 'line-through' : 'none', color: i.done_at ? 'var(--text-secondary)' : 'var(--text)' }}>{i.title}</div>
          {i.detail && !i.done_at && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{i.detail}</div>}
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>{i.done_at ? `Done ${day(i.done_at)}${i.done_by ? ` · ${i.done_by}` : ''}` : [i.area, `Added ${day(i.created_at)}`].filter(Boolean).join(' · ')}</div>
        </button>
      )}
    </div>
  )
  const body = (
    <>
      {error && <div style={{ fontSize: 14, color: '#E24B4A', padding: '8px 0' }}>The list didn’t load: {error}</div>}
      <form onSubmit={add} style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Add something to do…" aria-label="Add something to do" style={{ flex: 1, minWidth: 0, fontSize: 16 }} />
        <button className="btn btn-primary" disabled={saving || !text.trim()}>Add</button>
      </form>
      {todo.map(row)}
      {!todo.length && !error && <div style={{ fontSize: 14, color: 'var(--text-secondary)', padding: '8px 0' }}>Nothing to do. Add the first one above.</div>}
      {done.length > 0 && <>
        <button type="button" className="btn btn-sm" aria-expanded={showDone} style={{ margin: '10px 0' }} onClick={() => setShowDone(s => !s)}>{showDone ? 'Hide done' : `Show done (${done.length})`}</button>
        {showDone && done.map(row)}
      </>}
    </>
  )
  if (page) return (
    <div style={{ maxWidth: 720 }}>
      <div className="page-header"><h1 className="page-title">To-do list</h1></div>
      <div className="card" style={{ padding: '4px 14px 10px' }}>{body}</div>
    </div>
  )
  return (
    <div className="card" style={{ padding: 12, marginBottom: 12 }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, width: '100%', fontSize: 14 }}>
        <span aria-hidden="true" style={{ fontSize: 16 }}>✅</span><b>To-do list</b>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-tertiary)' }}>{todo.length ? `${todo.length} to do` : 'All done'} {open ? '▲' : '▼'}</span>
      </button>
      {open && body}
    </div>
  )
}
