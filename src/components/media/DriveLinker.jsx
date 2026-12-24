import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { fetchAll } from '../../lib/fetchAll.js'
import { footageUrl } from '../../lib/footageUrl.js'
import FightFootagePlayer from '../shared/FightFootagePlayer.jsx'
import { buildMatcher, PickAthlete } from '../crm/BoutsMatcher.jsx'
import { driveFootageType, footageCategory } from '../../lib/footageType.js'

// 🟢 Google Drive -> athletes (Dec 2026, admin only, Media tab).
// Videos in the club Drive "Media" folder (shared with the app's robot account as Viewer) are
// LINKED to athletes -- nothing is copied and nothing in Drive changes. The folder layout is
// "<Brand> Media / <Athlete name> / <Bouts | Sparring | Training | opponents …> / file", so the
// athlete and type are read from the path; an admin checks, ticks and adds.
//   Bouts / Sparring / Training -> athlete's 🥊 Fights, athlete can view (coach can switch off)
//   Opponents / anything else   -> athlete's Fights, coach only (coach can switch on)
//   "<Brand> Media / Study"     -> 📚 Study, coach only (can be shared later)
//   PKA Media                   -> left out for now
const TYPES = {
  bout: { label: 'Bout', athleteView: true },
  sparring: { label: 'Sparring', athleteView: true },
  training: { label: 'Training', athleteView: true },
  opponent: { label: 'Opponent', athleteView: false },
  other: { label: 'Other', athleteView: false },
  study: { label: 'Study', athleteView: false },
}
const nameOf = s => `${s?.members?.first_name || ''} ${s?.members?.last_name || ''}`.trim()
const stem = n => String(n).replace(/\.[^.]+$/, '')
const norm = s => String(s).toLowerCase().replace(/[^a-z]+/g, ' ').trim()

async function call(action, extra = {}) {
  const { data: sd } = await supabase.auth.getSession()
  const r = await fetch('/.netlify/functions/google-drive', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sd?.session?.access_token}` }, body: JSON.stringify({ action, ...extra }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || r.statusText)
  return j
}

export default function DriveLinker({ students: studentList, onChanged }) {
  const students = useMemo(() => Object.fromEntries((studentList || []).map(s => [s.id, s])), [studentList])
  const [vids, setVids] = useState(null)
  const [linked, setLinked] = useState(new Map())  // drive id -> { id, access_mode }
  const [edits, setEdits] = useState({})           // drive id -> { who, type, view }
  const [ticked, setTicked] = useState(new Set())
  const [show, setShow] = useState('ready')        // ready | check | added
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(150)
  const [busy, setBusy] = useState(null)
  const [adding, setAdding] = useState(null)
  const [playing, setPlaying] = useState(null)
  const [err, setErr] = useState(null)

  async function load() {
    setErr(null)
    try {
      const st = await call('status')
      const all = []
      for (const f of st.folders) {
        const j = await call('list', { folder_id: f.id })
        for (const v of j.videos) all.push({ ...v, path: `${f.name}/${v.path}` })
      }
      const { data: ff, error: fe } = await fetchAll(() => supabase.from('fight_footage').select('id, source_ref, access_mode, tags, rotation').eq('source', 'gdrive').order('id'))
      if (fe) throw new Error(fe.message)
      setLinked(new Map((ff || []).map(r => [r.source_ref, r])))
      setVids(all)
    } catch (e) { setErr(e.message) }
  }
  useEffect(() => { load() }, [])

  const suggest = useMemo(() => buildMatcher(students), [students])
  // what the folder path says about each video
  const auto = useMemo(() => {
    const byName = {}
    for (const s of Object.values(students)) { const k = norm(nameOf(s)); if (k) (byName[k] = byName[k] || []).push(s.id) }
    const m = {}
    for (const v of vids || []) {
      const segs = v.path.split('/').filter(Boolean)           // [Media, KRBA Media, Chantelle Reid, Bouts, …]
      const inner = segs.slice(1)                               // drop the shared "Media" folder itself
      const brand = inner[0] || ''
      const type = driveFootageType(inner, v.name)
      const folderName = inner[1] || ''
      let who = []
      if (type !== 'study') {
        const exact = byName[norm(folderName)] || []
        who = exact.length === 1 ? exact : (exact.length ? [] : suggest(folderName))
        if (who.length > 1) who = []                            // two people with that name -- pick by hand
      }
      const event = inner.slice(2).filter(x => !/^(bouts?|sparring|training|opponents?)$/i.test(x) && !/ (sparring|training|opponents)$/i.test(x)).pop() || ''
      m[v.id] = { who, type, view: TYPES[type].athleteView, skip: /^pka/i.test(brand), event, brand, ambiguous: (byName[norm(folderName)] || []).length > 1 || /jnr|snr/i.test(folderName) }
    }
    return m
  }, [vids, students, suggest])
  const cur = v => ({ ...auto[v.id], ...(edits[v.id] || {}) })
  const setEdit = (v, patch) => setEdits(e => ({ ...e, [v.id]: { ...(e[v.id] || {}), ...patch } }))

  const usable = (vids || []).filter(v => !auto[v.id]?.skip)
  const shown = useMemo(() => usable.filter(v => {
    const c = cur(v), isLinked = linked.has(v.id)
    if (show === 'added' ? !isLinked : isLinked) return false
    const ready = c.type === 'study' || c.who.length > 0
    if (show === 'ready' && !ready) return false
    if (show === 'check' && ready) return false
    if (q.trim() && !v.path.toLowerCase().includes(q.trim().toLowerCase())) return false
    return true
  }), [vids, linked, show, q, edits, auto])

  async function addTicked() {
    const todo = usable.filter(v => ticked.has(v.id) && !linked.has(v.id) && (cur(v).type === 'study' || cur(v).who.length))
    if (!todo.length) { alert('Tick videos that have an athlete (or are Study).'); return }
    if (!confirm(`Add ${todo.length} Drive video${todo.length === 1 ? '' : 's'}?\n\nBouts / sparring / training go in the athletes' Fights (they can watch unless you untick 👁). Opponents and Study are coach only. Nothing in Drive changes.`)) return
    setBusy({ done: 0, of: todo.length })
    const next = new Map(linked)
    try {
      for (const [i, v] of todo.entries()) {
        const c = cur(v)
        const title = c.event && !stem(v.name).toLowerCase().includes(c.event.toLowerCase()) ? `${c.event} – ${stem(v.name)}` : stem(v.name)
        const row = {
          title, kind: c.type === 'study' ? 'study' : 'fight', source: 'gdrive', source_ref: v.id, published: true,
          access_mode: c.view && c.who.length ? 'featured' : 'coach_only',
          tags: [TYPES[c.type].label, ...(c.event ? [c.event] : [])], uploaded_at: v.created || new Date().toISOString(),
          file_size_bytes: v.size || null,
        }
        const { data, error } = await supabase.from('fight_footage').insert(row).select('id, source_ref, access_mode, tags, rotation')
        if (error || !data?.length) throw new Error(/fight_footage_gdrive_uq/.test(error?.message || '') ? 'already added (refresh)' : error?.message || 'not saved')
        if (c.who.length) {
          const rows = c.who.map(student_id => ({ footage_id: data[0].id, student_id }))
          const a = await supabase.from('fight_footage_featured').insert(rows)
          if (a.error) throw new Error(a.error.message)
        }
        next.set(v.id, data[0])
        setBusy({ done: i + 1, of: todo.length })
      }
    } catch (e) { alert('Stopped: ' + e.message) }
    setLinked(next); setTicked(new Set()); setBusy(null); onChanged?.()
  }

  async function toggleView(v) {
    const row = linked.get(v.id)
    const to = row.access_mode === 'featured' ? 'coach_only' : 'featured'
    const { error } = await supabase.from('fight_footage').update({ access_mode: to }).eq('id', row.id)
    if (error) { alert(error.message); return }
    setLinked(m => new Map(m).set(v.id, { ...row, access_mode: to })); onChanged?.()
  }
  async function unlink(v) {
    if (!confirm(`Remove “${stem(v.name)}” from the app?\n\nThe video stays in Google Drive.`)) return
    const { error } = await supabase.from('fight_footage').delete().eq('id', linked.get(v.id).id)
    if (error) { alert(error.message); return }
    setLinked(m => { const n = new Map(m); n.delete(v.id); return n }); onChanged?.()
  }
  // added videos whose type now reads differently (e.g. sparring sat in a "Bouts" folder) -- file name + folders
  const resort = useMemo(() => (vids || []).filter(v => linked.has(v.id) && !auto[v.id]?.skip).map(v => {
    const row = linked.get(v.id), now = footageCategory(row), want = auto[v.id].type
    return now !== want && want !== 'study' && now !== 'study' ? { v, row, now, want } : null
  }).filter(Boolean), [vids, linked, auto])
  async function runResort() {
    const sum = {}; for (const r of resort) { const k = `${TYPES[r.now].label} → ${TYPES[r.want].label}`; sum[k] = (sum[k] || 0) + 1 }
    if (!confirm(`Re-sort ${resort.length} added video${resort.length === 1 ? '' : 's'}?\n\n${Object.entries(sum).map(([k, n]) => `${k}: ${n}`).join('\n')}\n\nOnly the type label changes (who can watch stays the same). Nothing in Drive changes.`)) return
    setBusy({ done: 0, of: resort.length })
    const next = new Map(linked)
    for (const [i, r] of resort.entries()) {
      const typeLabels = Object.values(TYPES).map(t => t.label.toLowerCase())
      const tags = [TYPES[r.want].label, ...(r.row.tags || []).filter(t => !typeLabels.includes(String(t).toLowerCase()))]
      const { error } = await supabase.from('fight_footage').update({ tags }).eq('id', r.row.id)
      if (error) { alert('Stopped: ' + error.message); break }
      next.set(r.v.id, { ...r.row, tags }); setBusy({ done: i + 1, of: resort.length })
    }
    setLinked(next); setBusy(null); onChanged?.()
  }
  async function changeType(v, type) {
    const row = linked.get(v.id)
    const typeLabels = Object.values(TYPES).map(t => t.label.toLowerCase())
    const tags = [TYPES[type].label, ...(row.tags || []).filter(t => !typeLabels.includes(String(t).toLowerCase()))]
    const { error } = await supabase.from('fight_footage').update({ tags }).eq('id', row.id)
    if (error) { alert(error.message); return }
    setLinked(m => new Map(m).set(v.id, { ...row, tags })); onChanged?.()
  }

  async function play(v) {
    try {
      const row = linked.get(v.id)
      const res = row ? await footageUrl({ id: row.id, source: 'gdrive' }) : await call('test_link', { file_id: v.id })
      if (res.error || !res.url) throw new Error(res.error || 'no link')
      setPlaying({ url: res.url, title: stem(v.name), footageId: row?.id, vid: v.id, rotation: row?.rotation || 0 })
    } catch (e) { alert("Couldn't open this video: " + e.message) }
  }

  if (err) return <div className="card" style={{ padding: 16, color: '#E24B4A' }}>{err}</div>
  if (!vids) return <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Reading the club Google Drive…</div>

  const pkaCount = vids.length - usable.length
  const readyCount = usable.filter(v => !linked.has(v.id) && (cur(v).type === 'study' || cur(v).who.length)).length
  const checkCount = usable.filter(v => !linked.has(v.id) && !(cur(v).type === 'study' || cur(v).who.length)).length
  return (
    <div>
      <div className="card" style={{ padding: 12, marginBottom: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
        🟢 <b style={{ color: 'var(--text)' }}>{usable.length}</b> videos in the club Drive · <b style={{ color: 'var(--text)' }}>{linked.size}</b> added · {pkaCount > 0 && <>{pkaCount} PKA left out for now · </>}
        <div style={{ marginTop: 4 }}>Athletes and types come from the folder names. 👁 = the athlete can watch it (switch on or off any time). Videos stream from Drive, nothing is copied. New videos are checked every Monday morning and admins get a phone notification when there are some to add.</div>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        {[['ready', `Ready (${readyCount})`], ['check', `Need an athlete (${checkCount})`], ['added', `✓ Added (${linked.size})`]].map(([k, l]) =>
          <button key={k} className={`btn btn-sm${show === k ? ' btn-primary' : ''}`} onClick={() => { setShow(k); setTicked(new Set()); setLimit(150) }}>{l}</button>)}
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search athlete / folder / file…" style={{ fontSize: 14, padding: '6px 8px', flex: 1, minWidth: 160 }} />
        <button className="btn btn-sm" onClick={() => { setVids(null); load() }} title="Read the Drive folder again">↻</button>
      </div>
      {show !== 'added' && ticked.size > 0 && (
        <div className="card" style={{ position: 'sticky', top: 'env(safe-area-inset-top, 0px)', zIndex: 5, padding: 10, marginBottom: 8, display: 'flex', gap: 6, alignItems: 'center', borderColor: '#1D9E75' }}>
          <b style={{ flex: 1 }}>{ticked.size} ticked</b>
          <button className="btn btn-sm btn-primary" disabled={!!busy} onClick={addTicked}>{busy ? `Adding ${busy.done}/${busy.of}…` : 'Add to the app'}</button>
          <button className="btn btn-sm" onClick={() => setTicked(new Set())}>Untick</button>
        </div>
      )}
      {show === 'check' && shown.length > 0 && (
        <button className="btn btn-sm" style={{ marginBottom: 8, marginRight: 6 }} onClick={() => setAdding('__all__')}>👤 Set one athlete for all {Math.min(shown.length, limit)} shown</button>
      )}
      {show === 'added' && resort.length > 0 && (
        <div className="card" style={{ padding: 10, marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center', borderColor: '#F5B841' }}>
          <span style={{ flex: 1, fontSize: 13 }}>🔄 {resort.length} added video{resort.length === 1 ? '' : 's'} look like a different type from the file name (e.g. sparring in a Bouts folder).</span>
          <button className="btn btn-sm btn-primary" disabled={!!busy} onClick={runResort}>{busy ? `Sorting ${busy.done}/${busy.of}…` : 'Re-sort'}</button>
        </div>
      )}
      {show === 'ready' && shown.length > 0 && (
        <button className="btn btn-sm" style={{ marginBottom: 8 }} onClick={() => setTicked(new Set(shown.map(v => v.id)))}>Tick all {shown.length} ready</button>
      )}
      {shown.slice(0, limit).map(v => {
        const c = cur(v), on = ticked.has(v.id), row = linked.get(v.id)
        const viewOn = row ? row.access_mode === 'featured' : (c.view && c.who.length > 0)
        return (
          <div key={v.id} className="card" style={{ padding: 10, marginBottom: 6, display: 'flex', gap: 10, alignItems: 'flex-start', borderColor: on ? '#1D9E75' : undefined }}>
            {show !== 'added' && <input type="checkbox" checked={on} onChange={() => setTicked(s => { const n = new Set(s); n.has(v.id) ? n.delete(v.id) : n.add(v.id); return n })} style={{ marginTop: 4, width: 18, height: 18 }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 600, fontSize: 14, overflowWrap: 'anywhere' }}>{stem(v.name)}</span>
                <button className="btn btn-sm" title="Play" onClick={() => play(v)} style={{ flexShrink: 0 }}>▶</button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.path.split('/').slice(1).join(' › ')}</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
                {show !== 'added'
                  ? <select value={c.type} onChange={e => setEdit(v, { type: e.target.value, view: TYPES[e.target.value].athleteView })} style={{ fontSize: 12, padding: '3px 6px' }}>
                      {Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
                    </select>
                  : footageCategory(row) === 'study'
                    ? <span className="badge" style={{ fontSize: 12 }}>Study</span>
                    : <select value={footageCategory(row)} onChange={e => changeType(v, e.target.value)} style={{ fontSize: 12, padding: '3px 6px' }} title="Change the type (moves it between Bouts / Sparring / Training / Opponents)">
                        {Object.entries(TYPES).filter(([k]) => k !== 'study').map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
                      </select>}
                {c.who.map(id => (
                  <span key={id} className="badge" style={{ fontSize: 12, display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    {nameOf(students[id]) || 'Unknown'}
                    {show !== 'added' && <button type="button" onClick={() => setEdit(v, { who: c.who.filter(x => x !== id) })} style={{ all: 'unset', cursor: 'pointer', fontWeight: 700 }}>×</button>}
                  </span>
                ))}
                {show !== 'added' && c.type !== 'study' && <button className="btn btn-sm" onClick={() => setAdding(v.id)}>{c.who.length ? '+ athlete' : c.ambiguous ? '+ which athlete?' : '+ athlete'}</button>}
                {c.type !== 'study' && (c.who.length > 0 || row) && (
                  <button className={`btn btn-sm${viewOn ? ' btn-primary' : ''}`} title={viewOn ? 'The athlete can watch this -- press for coach only' : 'Coach only -- press to let the athlete watch'}
                    onClick={() => row ? toggleView(v) : setEdit(v, { view: !c.view })}>{viewOn ? '👁 Athlete can view' : '🔒 Coach only'}</button>
                )}
                {c.type === 'study' && <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>📚 Study · coach only (share from the Study tab)</span>}
              </div>
            </div>
            {show === 'added' && <button className="btn btn-sm" onClick={() => unlink(v)}>Remove</button>}
          </div>
        )
      })}
      {shown.length > limit && <button className="btn" style={{ width: '100%' }} onClick={() => setLimit(l => l + 150)}>Show more ({shown.length - limit} left)</button>}
      {adding && <PickAthlete students={students} title="Who’s in this video?" onClose={() => setAdding(null)}
        onPick={id => {
          if (adding === '__all__') {   // e.g. every video in "Duane Reid Jnr" -> pick which Duane Reid once
            setEdits(e => { const n = { ...e }; for (const v of shown.slice(0, limit)) n[v.id] = { ...(n[v.id] || {}), who: [id] }; return n })
            setAdding(null); return
          }
          const v = vids.find(x => x.id === adding); setEdit(v, { who: [...new Set([...cur(v).who, id])] }); setAdding(null)
        }} />}
      {playing && (() => {
        // ‹ › step through the list as shown (same filter / search)
        const list = shown.slice(0, limit), i = list.findIndex(x => x.id === playing.vid)
        return <FightFootagePlayer key={playing.vid} videoUrl={playing.url} title={playing.title} footageId={playing.footageId} rotation={playing.rotation} isCoach autoPlay onClose={() => setPlaying(null)}
          onPrev={i > 0 ? () => play(list[i - 1]) : undefined} onNext={i >= 0 && i < list.length - 1 ? () => play(list[i + 1]) : undefined} />
      })()}
    </div>
  )
}
