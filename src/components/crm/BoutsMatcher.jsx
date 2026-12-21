import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { fetchAll } from '../../lib/fetchAll.js'

// 🥊 Bouts -> athletes (Dec 2026, admin only, inside 📚 Library).
// Fight videos in the club Dropbox are LINKED to the athletes in them -- nothing is copied
// and nothing in Dropbox changes. A linked bout shows in that athlete's 🥊 Fights (coach Media
// and the athlete app) and plays straight from Dropbox, only for people allowed to see it.
// The app SUGGESTS who's in each video from the folder / file name (full name, surname,
// initials like "CD v HUN" / "KRD LAT", or a distinctive first name); an admin ticks and confirms.

const nameOf = s => `${s?.members?.first_name || ''} ${s?.members?.last_name || ''}`.trim()
const folderOf = p => String(p).split('/').slice(0, -1).join('/')
const lastPart = p => String(p).split('/').filter(Boolean).pop() || ''
const stem = n => String(n).replace(/\.[^.]+$/, '')
const fmtDate = d => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const isCameraName = n => /^(vid|img|mov|pxl|dsc|video|whatsapp video|\d{8})[-_ ]?/i.test(n)

export function boutTitle(it) {
  const where = it.event_name || lastPart(folderOf(it.path))
  const n = stem(it.name)
  return isCameraName(n) ? where : `${where} – ${n}`
}

// who might be in this video, from the words in its path
export function buildMatcher(students) {
  const list = Object.values(students).filter(s => s?.members?.first_name && s?.members?.last_name)
  const count = (arr) => arr.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})
  const fn = s => s.members.first_name.trim().toLowerCase()
  const ln = s => s.members.last_name.replace(/\([^)]*\)/g, ' ').trim().toLowerCase()   // ignore (snr) / (jnr)
  const ini = s => (s.members.first_name.trim()[0] + ln(s).split(/[-\s]+/).map(x => x[0]).join('')).toUpperCase()
  const lnCount = count(list.map(ln)), fnCount = count(list.map(fn)), iniCount = count(list.map(ini))
  return function suggest(path) {
    const plain = String(path).replace(/[_.\-/()]+/g, ' ')
    const lower = ' ' + plain.toLowerCase().replace(/\s+/g, ' ') + ' '
    const upperWords = new Set(plain.split(/\s+/).filter(w => w.length >= 2 && w === w.toUpperCase() && /^[A-Z]+$/.test(w)))
    const scored = []
    for (const s of list) {
      let score = 0
      const f = fn(s), l = ln(s)
      if (lower.includes(` ${f} ${l.replace(/-/g, ' ')} `) || lower.includes(` ${f} ${l} `)) score = 3
      else if (l.length >= 5 && lnCount[l] === 1 && lower.includes(` ${l.replace(/-/g, ' ')} `)) score = 2
      else if (iniCount[ini(s)] === 1 && ini(s).length >= 2 && upperWords.has(ini(s))) score = 2
      else if (f.length >= 5 && fnCount[f] === 1 && lower.includes(` ${f} `)) score = 1
      if (score) scored.push([s.id, score])
    }
    if (!scored.length) return []
    const top = Math.max(...scored.map(x => x[1]))
    return scored.filter(x => x[1] === top).map(x => x[0])
  }
}

// create the link (one Fights row per video) and put the athletes on it
export async function linkBout(it, studentIds) {
  const { data, error } = await supabase.from('fight_footage').insert({
    title: boutTitle(it), kind: 'fight', source: 'dropbox', source_ref: it.dropbox_id, media_item_id: it.id,
    access_mode: 'featured', published: true, uploaded_at: it.taken_at || new Date().toISOString(),
  }).select('id')
  if (error || !data?.length) throw new Error(error?.message || 'not saved (no permission?)')
  const fid = data[0].id
  if (studentIds.length) {
    const rows = studentIds.map(student_id => ({ footage_id: fid, student_id }))
    const a = await supabase.from('fight_footage_featured').insert(rows)
    const b = await supabase.from('fight_footage_athletes').insert(rows)
    if (a.error || b.error) throw new Error((a.error || b.error).message)
  }
  return fid
}

// put athletes on a fight video's Fights link: makes the link if there isn't one yet,
// otherwise adds anyone not already on it. Returns how many athletes were newly added.
export async function linkOrAddBout(it, studentIds) {
  if (!studentIds.length) return 0
  const { data: ex } = await supabase.from('fight_footage').select('id').eq('media_item_id', it.id).limit(1)
  if (!ex?.length) { await linkBout(it, studentIds); return studentIds.length }
  const fid = ex[0].id
  const { data: on } = await supabase.from('fight_footage_athletes').select('student_id').eq('footage_id', fid)
  const have = new Set((on || []).map(r => r.student_id))
  const rows = studentIds.filter(id => !have.has(id)).map(student_id => ({ footage_id: fid, student_id }))
  if (!rows.length) return 0
  const a = await supabase.from('fight_footage_featured').insert(rows)
  const b = await supabase.from('fight_footage_athletes').insert(rows)
  if (a.error || b.error) throw new Error((a.error || b.error).message)
  return rows.length
}

// 👤 Opponent footage (Dec 2026): a video of someone our athletes may fight. One coach-only link per
// video (tag "Opponent"), shown in each chosen athlete's 👤 Opponents folder, and -- with the "Team"
// tag -- in Media › 👤 Opponents › Team for everyone on the coaching side. Athletes never see it
// unless a coach switches it on. Nothing is copied (plays from Dropbox).
export async function addOpponent(it, { studentIds = [], team = false }) {
  const { data: ex } = await supabase.from('fight_footage').select('id, tags')
    .eq('source', 'dropbox').eq('source_ref', it.dropbox_id).contains('tags', ['Opponent']).limit(1)
  let fid = ex?.[0]?.id
  if (!fid) {
    const tags = ['Opponent', ...(team ? ['Team'] : []), ...(it.event_name ? [it.event_name] : [])]
    const { data, error } = await supabase.from('fight_footage').insert({
      title: boutTitle(it), kind: 'fight', source: 'dropbox', source_ref: it.dropbox_id,
      access_mode: 'coach_only', published: true, tags, uploaded_at: it.taken_at || new Date().toISOString(),
    }).select('id')
    if (error || !data?.length) throw new Error(error?.message || 'not saved (no permission?)')
    fid = data[0].id
  } else if (team && !(ex[0].tags || []).includes('Team')) {
    const { error } = await supabase.from('fight_footage').update({ tags: [...ex[0].tags, 'Team'] }).eq('id', fid)
    if (error) throw new Error(error.message)
  }
  if (studentIds.length) {
    const { data: on } = await supabase.from('fight_footage_athletes').select('student_id').eq('footage_id', fid)
    const have = new Set((on || []).map(r => r.student_id))
    const rows = studentIds.filter(id => !have.has(id)).map(student_id => ({ footage_id: fid, student_id }))
    if (rows.length) { const { error } = await supabase.from('fight_footage_athletes').insert(rows); if (error) throw new Error(error.message) }
  }
  return fid
}

export function OpponentPicker({ students, item, onClose }) {
  const [q, setQ] = useState('')
  const [done, setDone] = useState([])     // labels added this time
  const [busy, setBusy] = useState(false)
  const list = Object.values(students).filter(s => nameOf(s) && (!q.trim() || nameOf(s).toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b))).slice(0, 40)
  async function add(opts, label) {
    setBusy(true)
    try { await addOpponent(item, opts); setDone(d => [...d, label]) } catch (e) { alert('Not added: ' + e.message) }
    setBusy(false)
  }
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(0,0,0,0.7)', padding: 12, overflowY: 'auto' }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card" style={{ maxWidth: 440, margin: '40px auto', padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}><b style={{ flex: 1 }}>👤 Add to Opponents</b><button className="btn btn-sm" onClick={onClose}>Done</button></div>
        <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 8 }}>Coach only. Athletes don’t see opponent footage unless a coach switches it on. Plays from Dropbox — nothing is copied.</div>
        <button className="btn btn-primary" disabled={busy || done.includes('Team')} style={{ width: '100%', marginBottom: 10 }} onClick={() => add({ team: true }, 'Team')}>
          {done.includes('Team') ? '✓ Added to Team opponents' : '🛡 Team opponents (whole team)'}
        </button>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>…and/or an athlete’s Opponents:</div>
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Type a name…" style={{ width: '100%', fontSize: 15, padding: 8, marginBottom: 8 }} />
        {list.map(s => {
          const on = done.includes(s.id)
          return <button key={s.id} className="btn" disabled={busy || on} style={{ width: '100%', justifyContent: 'flex-start', marginBottom: 4 }} onClick={() => add({ studentIds: [s.id] }, s.id)}>{on ? '✓ ' : ''}{nameOf(s)}</button>
        })}
      </div>
    </div>
  )
}

export default function BoutsMatcher({ students, onOpen }) {
  const [items, setItems] = useState(null)
  const [linked, setLinked] = useState(new Map())   // media_item_id -> footage id
  const [picks, setPicks] = useState({})            // item id -> [student ids] (edited suggestions)
  const [ticked, setTicked] = useState(new Set())
  const [show, setShow] = useState('suggested')     // suggested | all | added
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(100)
  const [busy, setBusy] = useState(null)
  const [adding, setAdding] = useState(null)        // item id whose athlete list is being edited
  const [err, setErr] = useState(null)

  async function load() {
    try {
      const { data: vids, error: ve } = await fetchAll(() => supabase.from('media_items').select('id, dropbox_id, path, name, taken_at, event_name, discipline, category')
        .eq('kind', 'video').eq('missing', false).eq('is_duplicate', false).eq('category', 'fight').order('taken_at', { ascending: false, nullsFirst: false }).order('id'))
      if (ve) throw new Error(ve.message)
      const { data: ff, error: fe } = await fetchAll(() => supabase.from('fight_footage').select('id, media_item_id').not('media_item_id', 'is', null).order('id'))
      if (fe) throw new Error(fe.message)
      setLinked(new Map(ff.map(r => [r.media_item_id, r.id])))
      setItems(vids)
    } catch (e) { setErr(e.message) }
  }
  useEffect(() => { load() }, [])

  const suggest = useMemo(() => buildMatcher(students), [students])
  const sugg = useMemo(() => {
    const m = {}
    for (const it of items || []) m[it.id] = suggest(it.path)
    return m
  }, [items, suggest])
  const who = it => picks[it.id] ?? sugg[it.id] ?? []

  const shown = useMemo(() => (items || []).filter(it => {
    if (show === 'added' ? !linked.has(it.id) : linked.has(it.id)) return false
    if (show === 'suggested' && !who(it).length) return false
    if (q.trim() && !it.path.toLowerCase().includes(q.trim().toLowerCase())) return false
    return true
  }), [items, linked, show, q, picks, sugg])

  async function addTicked(ids) {
    const todo = (items || []).filter(it => ids.includes(it.id) && !linked.has(it.id) && who(it).length)
    if (!todo.length) { alert('Tick videos that have at least one athlete.'); return }
    if (!confirm(`Add ${todo.length} bout${todo.length === 1 ? '' : 's'} to the athletes' 🥊 Fights?\n\nEach athlete will be able to watch their own bouts in the app. Nothing in Dropbox changes.`)) return
    setBusy({ done: 0, of: todo.length })
    const next = new Map(linked)
    try {
      for (const [i, it] of todo.entries()) {
        next.set(it.id, await linkBout(it, who(it)))
        setBusy({ done: i + 1, of: todo.length })
      }
    } catch (e) { alert('Stopped: ' + e.message) }
    setLinked(next); setTicked(new Set()); setBusy(null)
  }
  async function unlink(it) {
    if (!confirm(`Remove “${boutTitle(it)}” from the athletes' Fights?\n\nThe video stays in Dropbox and the Library.`)) return
    const fid = linked.get(it.id)
    const { error } = await supabase.from('fight_footage').delete().eq('id', fid)
    if (error) { alert(error.message); return }
    const next = new Map(linked); next.delete(it.id); setLinked(next)
  }

  if (err) return <div className="card" style={{ padding: 16, color: '#E24B4A' }}>{/source_ref|media_item_id/.test(err) ? 'Run supabase_bouts_from_library.sql first.' : err}</div>
  if (!items) return <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Loading fight videos…</div>

  const suggestedCount = items.filter(it => !linked.has(it.id) && (sugg[it.id] || []).length).length
  return (
    <div>
      <div className="card" style={{ padding: 12, marginBottom: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
        🥊 <b style={{ color: 'var(--text)' }}>{items.length.toLocaleString()}</b> fight videos in the Library · <b style={{ color: 'var(--text)' }}>{linked.size}</b> added to athletes · <b style={{ color: 'var(--text)' }}>{suggestedCount}</b> with a suggested athlete.
        <div style={{ marginTop: 4 }}>Suggestions come from folder and file names. Check them (▶ to watch), fix who’s in it, tick and add. Each athlete only ever sees their own bouts. Videos are linked, not copied.</div>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        {[['suggested', 'Suggested'], ['all', 'All not added'], ['added', '✓ Added']].map(([k, l]) => <button key={k} className={`btn btn-sm${show === k ? ' btn-primary' : ''}`} onClick={() => { setShow(k); setTicked(new Set()); setLimit(100) }}>{l}</button>)}
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search folder / file / name…" style={{ fontSize: 14, padding: '6px 8px', flex: 1, minWidth: 160 }} />
        <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{shown.length} shown</span>
      </div>
      {show !== 'added' && ticked.size > 0 && (
        <div className="card" style={{ position: 'sticky', top: 'env(safe-area-inset-top, 0px)', zIndex: 5, padding: 10, marginBottom: 8, display: 'flex', gap: 6, alignItems: 'center', borderColor: '#EC4899' }}>
          <b style={{ flex: 1 }}>{ticked.size} ticked</b>
          <button className="btn btn-sm btn-primary" disabled={!!busy} onClick={() => addTicked([...ticked])}>{busy ? `Adding ${busy.done}/${busy.of}…` : '🥊 Add to athletes’ Fights'}</button>
          <button className="btn btn-sm" onClick={() => setTicked(new Set())}>Untick</button>
        </div>
      )}
      {show !== 'added' && shown.length > 0 && (
        <button className="btn btn-sm" style={{ marginBottom: 8 }} onClick={() => setTicked(new Set(shown.slice(0, limit).filter(it => who(it).length).map(it => it.id)))}>Tick all shown with an athlete</button>
      )}
      {shown.slice(0, limit).map(it => {
        const ids = who(it), on = ticked.has(it.id)
        return (
          <div key={it.id} className="card" style={{ padding: 10, marginBottom: 6, display: 'flex', gap: 10, alignItems: 'flex-start', borderColor: on ? '#EC4899' : undefined }}>
            {show !== 'added' && <input type="checkbox" checked={on} onChange={() => setTicked(s => { const n = new Set(s); n.has(it.id) ? n.delete(it.id) : n.add(it.id); return n })} style={{ marginTop: 4, width: 18, height: 18 }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{boutTitle(it)} <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--text-tertiary)' }}>{fmtDate(it.taken_at)}</span></div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.path}</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
                {ids.map(id => (
                  <span key={id} className="badge" style={{ fontSize: 12, display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    {nameOf(students[id]) || 'Unknown'}
                    {show !== 'added' && <button type="button" onClick={() => setPicks(p => ({ ...p, [it.id]: ids.filter(x => x !== id) }))} style={{ all: 'unset', cursor: 'pointer', fontWeight: 700 }}>×</button>}
                  </span>
                ))}
                {show !== 'added' && <button className="btn btn-sm" onClick={() => setAdding(it.id)}>+ athlete</button>}
              </div>
            </div>
            <button className="btn btn-sm" onClick={() => onOpen(it)}>▶</button>
            {show === 'added' && <button className="btn btn-sm" onClick={() => unlink(it)}>Remove</button>}
          </div>
        )
      })}
      {shown.length > limit && <button className="btn" style={{ width: '100%' }} onClick={() => setLimit(l => l + 100)}>Show more ({shown.length - limit} left)</button>}
      {adding && <PickAthlete students={students} onClose={() => setAdding(null)}
        onPick={id => { const it = items.find(x => x.id === adding); setPicks(p => ({ ...p, [adding]: [...new Set([...who(it), id])] })); setAdding(null) }} />}
    </div>
  )
}

export function PickAthlete({ students, onPick, onClose, title = 'Who’s in this bout?' }) {
  const [q, setQ] = useState('')
  const list = Object.values(students).filter(s => nameOf(s) && (!q.trim() || nameOf(s).toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b))).slice(0, 40)
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(0,0,0,0.7)', padding: 12, overflowY: 'auto' }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card" style={{ maxWidth: 420, margin: '40px auto', padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}><b style={{ flex: 1 }}>{title}</b><button className="btn btn-sm" onClick={onClose}>✕</button></div>
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Type a name…" style={{ width: '100%', fontSize: 15, padding: 8, marginBottom: 8 }} />
        {list.map(s => <button key={s.id} className="btn" style={{ width: '100%', justifyContent: 'flex-start', marginBottom: 4 }} onClick={() => onPick(s.id)}>{nameOf(s)}</button>)}
      </div>
    </div>
  )
}
